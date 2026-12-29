import { LINE_HISTORY_LIMIT } from '#vscode/tools/commit-facts';

/** The texts and choices of the side bar that the hover has not. */
export const SIDE_BAR = {
  /** The rows of the side bar's lists that no other text names. */
  panel: {
    /** The icon of a change. */
    changeIcon: 'git-commit',
    separator: ' · ',
    /** The text of a view without rows. */
    empty: 'Put the cursor on a line of a file in a git repository.',
    cutIcon: 'ellipsis',
  },
  /** The most files of a commit that are counted by kind. */
  filesMax: 1000,
  pinned: 'Pinned',
  unreadable: { icon: 'warning', text: 'git could not read this commit.' },
  files: ['changed file', 'changed files'],
  /** In place of the counts when what was before the commit is not in the clone. */
  cutIcon: 'info',
  /** Before the reason why a line has no commit. */
  withoutIcon: 'info',
  history: {
    /** Before the path a file had before the commit. */
    from: 'from',
    /** After the newest changes of a line when there are more. */
    lineCut: `Only the newest ${LINE_HISTORY_LIMIT} changes are listed.`,
    fileNone: 'No commit has changed this file yet.',
    lineNone: 'No commit has changed this line yet.',
    lineUnread: 'git could not read the history of this line.',
    /** The room of a function's name beside the title, in narrow letters. */
    nameColumns: 60,
    functionNone: 'This function is not committed yet.',
    functionUnread: 'git could not read the history of this function.',
    missing: 'The earlier history is not in this clone.',
    /** The last row of a list that may go on under another name, which only a fetch tells. */
    rest: {
      ask: {
        icon: 'cloud-download',
        text: 'Fetch to look for earlier history',
        tooltip:
          'This is a partial clone. Without the contents, it is not known whether one of these commits added the file or renamed it.',
      },
      failed: {
        icon: 'warning',
        text: 'Fetch failed. Try again',
        tooltip:
          'Fetching the earlier history failed. Check the network and your git sign-in for this remote.',
      },
      /** While it is fetched, in place of the icon. */
      fetchingIcon: 'sync~spin',
    },
    missingBefore:
      'This clone has no history before this commit, so nothing is known of the file before it.',
  },
  changedFiles: {
    /** As the manifest has it. */
    name: 'Changed Files',
    binary: 'binary',
    submodule: 'submodule',
    /** Before the path that a renamed file had. */
    from: '←',
    none: 'This commit changed no files.',
    unread: 'git could not read the files of this commit.',
    /** Around the number of the files that are listed and that of all. */
    cut: ['Only the first', 'of', 'files are listed.'],
  },
} as const;
