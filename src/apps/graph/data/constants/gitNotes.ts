/**
 * What git notes of an operation it is in the middle of, by the names in the folder of a worktree. Each stands here
 * only: one of them moved from a file to a table once, and a copy that was forgotten did not see it.
 */
export const GIT_NOTE = {
  /** The folders in which the two ways to rebase keep their notes; the first makes commits, the second patches. */
  rebaseMerge: 'rebase-merge',
  rebaseApply: 'rebase-apply',
  /** The commits that are still to be picked or reverted, each in a line: its command, its id, its title. */
  sequence: 'sequencer/todo',
} as const;

/** The same as references: git keeps them in a file, and a reftable repository in its tables. */
export const GIT_NOTE_REF = {
  /** Written once the files are merged. */
  merged: 'MERGE_HEAD',
  /** Where a merge put changes away. */
  mergeAutostash: 'MERGE_AUTOSTASH',
  /** What names the commit in work. */
  picked: 'CHERRY_PICK_HEAD',
  reverted: 'REVERT_HEAD',
} as const;
