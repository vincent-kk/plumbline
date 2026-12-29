import { PULL_TEXT } from '#vscode/tools/pull-words';
import type { Told } from '../types/told';
import { MOST_MESSAGE_CHARACTERS } from './messageLimit';

/** The words of the page. Those of pull requests, files and failures come from the host. */
export const TEXTS = {
  whose: { requested: 'To review', mine: 'Mine', all: 'All' },
  whoseLabel: 'Which pull requests',
  states: { open: 'Open', merged: 'Merged', closed: 'Closed' },
  /** What is counted; more than one of them has an s. */
  counted: { file: 'file', commit: 'commit', comment: 'comment' },
  decisions: {
    approved: 'Approved',
    'changes-requested': 'Changes requested',
    'review-required': 'Review required',
  },
  checks: {
    passed: 'Checks passed',
    failed: 'Checks failed',
    pending: 'Checks running',
    unknown: 'Checks unknown',
  },
  /** Of the edges by which a part is made higher, which only a screen reader says. */
  heights: {
    preview: 'Height of the preview',
    description: 'Height of the description',
    commits: 'Height of the commits',
  },
  stateLabel: 'State',
  chooseRepository: 'Choose a repository',
  noRepository: 'No repository',
  noneFound: 'No pull requests here.',
  more: 'Show More',
  pressOne:
    'Press a pull request to see what it is about. Press it twice to review it.',
  reading: 'Reading',
  marksFailed: 'GitHub did not tell of the reviews and the checks',
  notSent: 'not sent',
  start: 'Start Review',
  goOn: 'Continue Review',
  noBody: 'No description.',
  description: 'Description',
  back: 'Pull requests',
  /** Of the list, which only a screen reader says. */
  pullRequests: 'Pull requests',
  website: 'Open on GitHub',
  /** Before the name of a branch: what a press on a button for it does, and `on` for why the one that switches does nothing. */
  branch: {
    ...{ switch: 'Switch to', back: 'Back to', on: 'You are on' },
    stop: 'Stop switching to',
  },
  /** Before a name in the line for the branch, by what git is at or where the user is. */
  branchLine: { switch: 'Switching to', back: 'Going back to', on: 'On' },
  commits: 'Commits',
  allChanges: 'All changes',
  allTitle: 'Everything that the pull request changes',
  changes: 'Changes',
  changedFiles: 'Changed files',
  all: 'all',
  hide: 'Hide',
  /** Around the name of a filter that is on. */
  ...{ show: 'Show', again: 'again' },
  /** Behind a number of files. */
  areHidden: 'hidden',
  /** What a press on the box of a folder does not mark. */
  leftAlone: [
    'hidden file is left as it is',
    'hidden files are left as they are',
  ],
  hideLabel: 'What to hide',
  viewed: 'Viewed',
  /** Behind how many of how many. */
  areViewed: 'viewed',
  viewedFiles: 'files that you viewed',
  showAll: 'Show all',
  viewAsList: 'View as List',
  viewAsTree: 'View as Tree',
  newer: 'Newer commit ([)',
  older: 'Older commit (])',
  changed: 'changed',
  changedTitle: 'Changed since you viewed it',
  unsentComments: 'Comments that were not sent',
  threads: 'Conversations on GitHub',
  noText: 'nothing to compare',
  waits: 'Not sent yet',
  waitingMessage: 'message',
  waitingVerdict: {
    ...{ approve: 'approval', 'request-changes': 'request for changes' },
  },
  nothingWaits: 'Nothing to send yet',
  waitsTitle: 'Nothing goes to GitHub before you send the review',
  finish: 'Finish Review',
  yourReview: 'Your review',
  message: 'Message',
  messageTitle: 'Message for the whole review',
  optional: 'Message (optional)',
  needed: 'Message, needed to request changes',
  send: 'Send to GitHub',
  sending: 'Sending…',
  cancel: 'Cancel',
  /** While newer commits are not shown. */
  behind: 'New commits came. The review is sent for those shown here.',
  behindMarks:
    'New commits came. The review is sent for those shown here, and viewed marks are not sent.',
  behindApproval: 'Your approval is not for the newer commits.',
  /** Once the field for a message is full. */
  full: `This is as long as a message on GitHub can be: ${MOST_MESSAGE_CHARACTERS.toLocaleString('en-US')} characters.`,
  /** What became of a press on `send`. */
  ends: {
    /** Before what arrived. */
    sent: 'Sent to GitHub',
    nothing: 'Nothing was sent.',
    /** The parts that arrived. */
    ...{ review: 'review', of: 'of', mark: 'viewed mark' },
    newCommits: 'New commits came, which are shown now',
    /** Behind a number of marks. */
    ...{ wasNot: 'was not sent', wereNot: 'were not sent' },
    /** Before a time. */
    from: 'Send it again from',
    now: 'It can be sent again.',
  },
  notMine: 'Not on your own pull request',
} as const;

/** What a review can say, with what each word means. */
export const VERDICTS = [
  ['comment', 'Comment', 'No verdict'],
  ['approve', 'Approve', 'Ready to merge'],
  ['request-changes', 'Request changes', 'Needed before merging'],
] as const;

export const KINDS = {
  A: 'Added',
  M: 'Modified',
  D: 'Deleted',
  R: 'Renamed',
  T: 'Of another type',
} as const;

/** What the button beside a sentence of the host says. */
export const TOLD_ACTS: Readonly<Record<NonNullable<Told['act']>, string>> = {
  retry: 'Try Again',
  signIn: PULL_TEXT.signIn.text,
  repository: 'Choose a Repository…',
};

/** What else is said of a file or a folder of which GitHub has not told. */
export const NOT_TOLD = 'GitHub has not told whether you viewed it';

/** What a box says when the pointer rests on it. */
export const BOXES = {
  on: 'Viewed',
  off: 'Mark as viewed',
  mixed: 'Mark the rest as viewed',
  unknown: `Mark as viewed. ${NOT_TOLD}`,
} as const;
