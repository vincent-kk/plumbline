import {
  GIT_DIFF_FORM,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '@plumbline/tools/git';
import type { LineRange } from '../../types/commentVerdict';
import type { ChangedFile } from '../../types/pullDiff';

/** The lines around a change that GitHub shows with it, and takes a comment on. */
const AROUND = '--unified=3';
const NO_CONTENT = /^0+$/;
/** The lines of the new side in the head of each part of a diff; the number of one line is left out. */
const NEW_SIDE = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm;

/**
 * Lists the lines of the new side of a file on which GitHub takes a comment: those that changed and the ones around them.
 * On any other line it refuses the comment, and the whole review with it.
 * @returns Nothing in the list for a deleted file and for one without lines. An added file has all of its lines.
 */
export async function changedLines(
  runner: Pick<GitRunner, 'run'>,
  wt: Worktree,
  { newId, oldId }: Pick<ChangedFile, 'newId' | 'oldId'>,
  signal?: AbortSignal,
): Promise<Result<readonly LineRange[], GitError>> {
  if (NO_CONTENT.test(newId) || newId === oldId) {
    return { ok: true, value: [] };
  }
  if (NO_CONTENT.test(oldId)) {
    return { ok: true, value: [{ start: 0, end: Infinity }] };
  }
  const diff = await runner.run(
    wt,
    [
      ...[GIT_SUBCOMMAND.diff, ...GIT_DIFF_FORM, AROUND, oldId, newId],
      GIT_OPTION.beforePaths,
    ],
    { signal },
  );
  if (!diff.ok) {
    return diff;
  }
  const heads = Buffer.from(diff.value).toString().matchAll(NEW_SIDE);
  const ranges = Array.from(heads, ([, first = '', count = '1']) => ({
    start: Number(first) - 1,
    end: Number(first) - 1 + Number(count),
  }));
  return { ok: true, value: ranges.filter(({ end, start }) => end > start) };
}
