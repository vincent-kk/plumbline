import type { GitRunner } from '@plumbline/core/tools/git';
import type { ReviewComment } from '@plumbline/core/src/tools/github/types/writing';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import {
  changedLines,
  type ChangedFile,
} from '@plumbline/core/features/pull-request/diff';

/** The lines around a change that count as part of it. */
const AROUND = 3;

/** Where the review of a check comments. */
export interface Places {
  readonly changed: Omit<ReviewComment, 'body'>;
  /** A line that did not change itself; missing when every change begins at the first line of its file. */
  readonly beside?: Omit<ReviewComment, 'body'>;
}

/**
 * Chooses a line that a pull request changed and one beside it, in a file whose first change adds lines only, so that both
 * are known without reading the text.
 * @returns Nothing when no file has a line to comment on.
 */
export async function choosePlaces(
  runner: GitRunner,
  wt: RepoWorktree,
  files: readonly ChangedFile[],
): Promise<Places | undefined> {
  let changed: Places['changed'] | undefined;
  for (const file of files) {
    const { additions = 0, deletions, path, status } = file;
    if (additions === 0 || deletions !== 0) {
      continue;
    }
    const lines = await changedLines(runner, wt, file);
    const ranges = lines.ok ? lines.value : [];
    const inside = ranges.find(({ start }) => start > 0);
    if (status === 'modified' && inside !== undefined) {
      const beside = inside.start + 1;
      return {
        beside: { path, line: beside },
        changed: { path, line: beside + AROUND },
      };
    }
    if (status === 'added' && ranges.length > 0) {
      changed ??= { path, line: 1 };
    }
  }
  return changed && { changed };
}
