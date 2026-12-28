/** The ids of the views, as the manifest contributes them. */
export const SIDE_BAR_VIEW = {
  commitDetails: 'plumbline.commitDetails',
  changedFiles: 'plumbline.changedFiles',
  lineHistory: 'plumbline.lineHistory',
  fileHistory: 'plumbline.fileHistory',
} as const;

/** The context key by which the head of `Commit Details` shows `Pin` or `Unpin`. */
export const PINNED_KEY = 'plumbline.commitDetailsPinned';

/** Its values; it has none while no commit is shown. */
export const PIN_STATE = { free: 'free', pinned: 'pinned' } as const;

/** The context key by which the head of `Changed Files` offers to open them all. */
export const HAS_COMMIT_KEY = 'plumbline.changedFilesHasCommit';

/** The id of the last row of a history that may go on, and then of the commit that takes its place. */
export const REST_ROW_ID = 'rest';

/** By which the manifest gives a row of a history its icons; that with a page has one more. */
export const ROW_CONTEXT = {
  change: 'plumblineChange',
  withPull: 'plumblineChangeWithPull',
} as const;
