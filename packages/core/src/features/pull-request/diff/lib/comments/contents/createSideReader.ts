import {
  GIT_DIFF_FORM,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import type { Comparison } from '#core/features/pull-request/diff/types/comparison';
import type { ChangedFile } from '#core/features/pull-request/diff/types/pullDiff';
import type { SourceText } from '#core/features/pull-request/diff/types/sourceText';
import { createGitReading } from './createGitReading';
import { ALL_LINES, parseComparison } from './parseComparison';
import { obstacleOf, type Failure } from './obstacleOf';
import { readSizes } from './readSizes';
import { toComparison } from './toComparison';

const CONTENT = 'blob';
const NONE = /^0+$/;

/** Reads the two sides of one changed file. */
export interface SideReader {
  /** Reads both sides of a file that has both, with all that differs. */
  comparison(): Promise<Comparison | Failure>;
  /** Reads both sides; the one that has no file is empty. */
  texts(): Promise<readonly [SourceText, SourceText] | Failure>;
}

/**
 * Creates the reader of one file. It reads by the ids of the contents, which the diff has.
 * @param options - Those of its calls of git.
 */
export function createSideReader(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  file: ChangedFile,
  options: { readonly signal: AbortSignal; readonly background: boolean },
): SideReader {
  const { path, oldPath = path, oldId, newId } = file;
  const read = createGitReading(runner, wt, options);
  /** Tells what keeps the sides from being read, before a large one is in memory. */
  const obstacle = async (
    ids: readonly Sha[],
  ): Promise<Failure | undefined> => {
    const sizes = await readSizes(read, ids);
    return sizes === undefined ? 'unread' : obstacleOf(sizes);
  };
  return {
    comparison: async () => {
      const failure = await obstacle([oldId, newId]);
      if (failure !== undefined) {
        return failure;
      }
      const args = [GIT_SUBCOMMAND.diff, ...GIT_DIFF_FORM, ALL_LINES];
      const diff = await read([...args, oldId, newId, GIT_OPTION.beforePaths]);
      const parsed = diff && parseComparison(diff.toString());
      return parsed === undefined ? 'unread' : toComparison(file, parsed);
    },
    texts: async () => {
      const failure = await obstacle(
        [oldId, newId].filter((id) => !NONE.test(id)),
      );
      if (failure !== undefined) {
        return failure;
      }
      const [base, head] = await Promise.all(
        [oldId, newId].map((id) =>
          NONE.test(id) ? '' : read([GIT_SUBCOMMAND.catFile, CONTENT, id]),
        ),
      );
      return base === undefined || head === undefined
        ? 'unread'
        : [
            { name: oldPath, text: base.toString() },
            { name: path, text: head.toString() },
          ];
    },
  };
}
