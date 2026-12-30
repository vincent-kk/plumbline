import { HISTORY_LIMIT } from './historyLimit';

/** What is said of one commit wherever it is shown, and how much of it is read. */
export const COMMIT_TEXT = {
  notCommitted: 'Not committed yet',
  /** The codicon of a line not committed yet, in the hover and code lenses. */
  notCommittedIcon: 'edit',
  /** Behind the user's own name (card `len-22`), and in the place of one that is empty or has no room. */
  youMark: ' (You)',
  you: 'You',
  /** In the tooltip of the time of a line not committed yet, which git knows none for. */
  fileTimeTip: 'When the file was last changed',
  /** The last item of a file history cut at its limit. */
  historyCut: `Only the newest ${HISTORY_LIMIT} commits are listed.`,
  /** Characters of a title and of a message that are read; the rest is in the commit. */
  titleLimit: 2000,
  bodyLimit: 10_000,
  dateIcon: 'calendar',
  showAll: 'Show all',
  showLess: 'Show less',
  /** In the tooltip of the commit id, when blame passed over an ignored revision. */
  ignoredTip:
    'Blame skipped a newer change of this line that .git-blame-ignore-revs lists.',
  /** Said of the commit of a line where a shallow clone ends, below its pull requests. */
  cloneEnd: {
    icon: 'info',
    text: 'This clone ends at this commit, so the line can be older',
  },
} as const;
