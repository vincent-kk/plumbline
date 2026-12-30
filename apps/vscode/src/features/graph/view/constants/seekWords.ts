import type { SeekEnd } from '#vscode/features/graph/host';

/** What is said while the graph looks for a commit that another view named, and when it does not go there. */
export const SEEK_WORDS = {
  /** Before the id. */
  waiting: 'Looking for commit',
  /** Before the id, and before the reason. */
  commit: 'Commit',
  unfilter: 'Clear Filters and Show',
} as const;

/** Why the graph does not go to a commit, behind its id. A new reason without a text does not compile. */
export const SEEK_ENDS: Readonly<Record<SeekEnd, string>> = {
  hidden: 'is hidden by the filters of the graph',
  apart: 'is on no branch or tag, so the graph does not show it',
  'cut-off':
    'can be on a branch before this clone ends, so the graph does not show it. git fetch --unshallow in a terminal brings the rest',
  missing: 'is not in this clone',
  unread:
    'was not found, since git could not read the repository. Please press once more',
  'no-repository': 'is in a repository that is not in this window any more',
};
