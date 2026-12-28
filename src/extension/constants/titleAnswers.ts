import { COMMANDS, REVIEW_HEAD_COMMANDS } from './commands';

/**
 * The buttons in title bars that one waits for, with the condition by which the manifest shows what has become of a press. VS Code draws
 * these bars, and the icon of a command stays the same, so each button has two more commands that take its place: `.running` and `.done`.
 */
export const TITLE_ANSWERS = {
  refresh: {
    command: REVIEW_HEAD_COMMANDS.refresh,
    contextKey: 'plumbline.reviewRefreshAnswer',
  },
  openAll: {
    command: REVIEW_HEAD_COMMANDS.openAll,
    contextKey: 'plumbline.reviewOpenAllAnswer',
  },
  openCommit: {
    command: COMMANDS.openChangedFiles,
    contextKey: 'plumbline.openCommitAnswer',
  },
  previousOfCommit: {
    command: COMMANDS.openPreviousOfCommit,
    contextKey: 'plumbline.previousOfCommitAnswer',
  },
  nextOfCommit: {
    command: COMMANDS.openNextOfCommit,
    contextKey: 'plumbline.nextOfCommitAnswer',
  },
  previousOfReview: {
    command: REVIEW_HEAD_COMMANDS.openPrevious,
    contextKey: 'plumbline.previousOfReviewAnswer',
  },
  nextOfReview: {
    command: REVIEW_HEAD_COMMANDS.openNext,
    contextKey: 'plumbline.nextOfReviewAnswer',
  },
} as const;

/**
 * From this many files on the user waits for sure, and VS Code shows nothing new meanwhile. It needs 2 to 3 ms for each of up to 1,000 files,
 * and beyond that the time grows with the square of their number.
 */
export const LONG_FILES = 100;
/** How long VS Code needs to draw another icon in a title bar, in milliseconds. It puts changes of these bars off by 50. */
export const DRAWN_MS = 100;
