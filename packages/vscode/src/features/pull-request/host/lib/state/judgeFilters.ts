import type {
  ChangedFile,
  CommentJudge,
} from '@plumbline/core/features/pull-request/diff';
import type {
  Comparison,
  FilterOutcome,
  JudgedFiles,
  Place,
} from '../../types/review';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import { attempt } from './attempt';
import { leaveCommentOnly, type LeftFiles } from './leaveCommentOnly';
import { pullProblem } from './pullProblem';

/**
 * Judges the files of a comparison by each filter that is on, apart from the others, so that one that
 * cannot be used or hides nothing is known by its name. Without a commit to compare with, none can be used.
 * @param on - The names of the filters that are on.
 * @returns The files that are left; `undefined` when git was ended for `signal`.
 */
export async function judgeFilters(
  deps: Pick<ReviewDependencies, 'filters' | 'visibleFiles' | 'nowSeconds'> & {
    readonly comments?: Pick<CommentJudge, 'judgeAll'>;
  },
  {
    repository,
    worktree,
  }: Pick<Place, 'worktree'> & {
    /** For the words of a problem. */
    readonly repository: Pick<Place['repository'], 'host'>;
  },
  comparison: Comparison,
  on: ReadonlySet<string>,
  signal: AbortSignal,
): Promise<JudgedFiles | undefined> {
  const filters = deps.filters(worktree).filter(({ name }) => on.has(name));
  const { comments } = deps;
  const { base, head, files: all } = comparison;
  const answers = await Promise.all(
    filters.map(async ({ exclude, hideCommentOnly }) => {
      if (base === undefined) {
        return { ok: false, error: { kind: 'unexpected' } } as const;
      }
      const span = { ...comparison, base };
      const seen = await attempt(() =>
        deps.visibleFiles(worktree, span, exclude, signal),
      );
      if (!seen.ok) {
        return seen;
      }
      const files = seen.value;
      const left: LeftFiles =
        hideCommentOnly && comments !== undefined
          ? await leaveCommentOnly(
              comments,
              worktree,
              { base, head },
              files,
              signal,
            )
          : { files, unjudged: [] };
      return { ok: true, value: left } as const;
    }),
  );
  if (signal.aborted) {
    return undefined;
  }
  const applied = new Map<string, FilterOutcome>();
  /** What another filter hides is not shown, whatever is known of its comments. */
  const isShown = (file: ChangedFile) =>
    answers.every((seen) => !seen.ok || seen.value.files.includes(file));
  let visible = all;
  for (const [at, { name }] of filters.entries()) {
    const seen = answers[at];
    if (seen === undefined) {
      return undefined;
    }
    if (seen.ok) {
      const { files } = seen.value;
      const unjudged = seen.value.unjudged.filter(isShown).length;
      const left = new Set(files);
      visible = visible.filter((file) => left.has(file));
      applied.set(name, {
        hidden: all.length - left.size,
        ...(unjudged > 0 && { unjudged }),
      });
    } else if (seen.error.kind === 'cancelled') {
      return undefined;
    } else {
      const { host } = repository;
      const problem = pullProblem(seen.error, host, deps.nowSeconds());
      applied.set(name, { problem });
    }
  }
  return { comparison, visible, applied };
}
