import type { FolderState } from '#vscode/features/pull-request/view/types/listed';

/** How many files are in sight below a folder. */
export interface Tally {
  readonly count: number;
  /** Those of which it is known whether they were viewed, by GitHub or by a tick. */
  readonly known: number;
  readonly read: number;
}

/**
 * Tells how much of a folder was viewed. A press marks all of it, also what GitHub has not told of, and takes that back when all
 * was viewed. Files that are hidden are none of it: GitHub would else be told that somebody viewed what was hidden from
 * them.
 */
export function folderState({ count, known, read }: Tally): FolderState {
  return {
    read,
    box:
      known === 0
        ? 'unknown'
        : read === count
          ? 'on'
          : read > 0
            ? 'mixed'
            : 'off',
    isViewed: read < count,
  };
}
