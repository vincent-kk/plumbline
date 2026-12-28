import type { ReviewCase } from '../review/reviewCase';
import { contentAt } from '../review/answers/contentAt';
import { USUAL } from './rows';
import type { Scene } from './scene';

const scene = (
  title: string,
  review: ReviewCase,
  expected: Scene['expect'] | string,
): Scene => ({
  title: `Review: ${title}`,
  world: { rows: USUAL, contentAt },
  review,
  expect:
    typeof expected === 'string'
      ? { anchor: 'review', text: expected }
      : expected,
});
const HINGE = 'src/doors/hinge.ts';
const ALL_OPEN = { whose: 'all', state: 'open' } as const;
const CLOSED = { whose: 'all', state: 'closed' } as const;
const MERGED = { whose: 'all', state: 'merged' } as const;
const DEEP = { list: ALL_OPEN, pull: 47 } as const;
const COMMENTED = {
  ...{ path: HINGE, line: 5 },
  body: 'Can a door have hinges on both sides? Then the right ones would never be measured.',
};
/** Folds the description, as somebody who has read it. */
const FOLD = 'Description';
/** The button for the branch of the usual pull request. */
const SWITCH = 'Switch to “feature/doors”';
/** What it says once that is checked out. */
const ON = 'You are on “feature/doors”';
const DRAWINGS = 'Viewed packages/house-app/src/features/drawings';

/** The page of the review is there once its way back has the focus. */
const BACK_AND_FORTH = [
  ...['Pull requests', 'press twice Measure doors as well as walls'],
  'focus is Pull requests',
];

const CHOOSING: readonly Scene[] = [
  scene('a pull request is chosen', { previewed: 41 }, 'Start Review'),
  scene('nothing is chosen yet', { list: ALL_OPEN }, 'Press a pull request'),
  scene('a list is read', { listing: 'never-ends' }, 'Reading…'),
  scene(
    'a sign-in is needed',
    { listing: 'needs-sign-in' },
    'Sign In to GitHub…',
  ),
  scene(
    'there is none in a list',
    { list: { whose: 'mine', state: 'closed' } },
    'No pull requests here.',
  ),
  scene(
    'reviews and checks could not be asked for',
    { list: ALL_OPEN, hasNoMarks: true },
    'GitHub did not tell of the reviews and the checks',
  ),
  scene(
    'one press shows what it is about',
    { list: ALL_OPEN, presses: ['Read a laser, also through a window'] },
    'A beam that goes through a window',
  ),
  scene(
    'your own pull request',
    { list: ALL_OPEN, presses: ['Update the tools'] },
    'me-example (You)',
  ),
  scene(
    'the button begins the review',
    { presses: ['Measure doors as well as walls', 'Start Review'] },
    '2 / 10 viewed',
  ),
  scene(
    'two presses begin the review',
    {
      presses: [
        'press twice Measure doors as well as walls',
        ...['Viewed hinge.ts', 'hinge.ts'],
      ],
    },
    '3 / 10 viewed',
  ),
  scene(
    'two presses begin the review while the page is busy',
    {
      presses: [
        'press twice while the page is busy Measure doors as well as walls',
        ...['Viewed hinge.ts', 'hinge.ts'],
      ],
    },
    '3 / 10 viewed',
  ),
  scene(
    'a pull request is pressed while the list comes',
    {
      presses: [
        'press Measure doors as well as walls while told again',
        'Start Review',
      ],
    },
    '2 / 10 viewed',
  ),
  scene(
    'a box is pressed while something comes',
    { pull: 41, presses: ['press Viewed hinge.ts while told again'] },
    '3 / 10 viewed',
  ),
  ...['hinge.ts', 'src/doors'].map((name) =>
    scene(
      `the box of ${name} is pressed while the files of another commit come`,
      {
        ...{ pull: 41 },
        presses: [
          `press Viewed ${name} while told another head`,
          'ticked for the commit in sight',
        ],
      },
      'viewed',
    ),
  ),
  scene(
    'a commit is pressed that goes away meanwhile',
    {
      ...{ pull: 41 },
      presses: ['press Find the hinges of an open door while told no commits'],
    },
    '2 / 10 viewed',
  ),
  scene(
    'the message is sent right after a letter',
    {
      ...{ pull: 41 },
      presses: [
        ...['Finish Review', 'Message', 'press Send to GitHub after a letter'],
      ],
    },
    'Finish Review',
  ),
  scene(
    'a button is pressed by a key while something comes',
    { pull: 41, presses: ['press by Space Finish Review while told again'] },
    'Approve',
  ),
  scene(
    'back at the list with something to send',
    { pull: 41, presses: ['Viewed hinge.ts', 'Pull requests'] },
    '1 not sent',
  ),
  scene('a long text in the preview', { previewed: 58 }, 'Start Review'),
  scene(
    'the preview at the end of its text',
    {
      // Its text is there once the button after it is.
      previewed: 58,
      presses: ['focus on Start Review', 'key Shift+Tab', 'key End'],
    },
    'Step 14',
  ),
  scene(
    'the list is scrolled while something comes',
    {
      ...{ list: MERGED, previewed: 30 },
      presses: ['scroll .list on by 120 while told again'],
    },
    'Start Review',
  ),
  scene(
    'a long list above the preview',
    { list: MERGED, previewed: 30 },
    'Start Review',
  ),
  scene(
    'more of a list',
    { list: MERGED, presses: ['Show More'] },
    'Begin with one wall',
  ),
  scene(
    'the preview is made higher',
    {
      ...{ list: MERGED, previewed: 30 },
      presses: ['drag Height of the preview by -150'],
    },
    'Start Review',
  ),
  scene(
    'a description that a stranger wrote',
    { list: CLOSED, previewed: 13 },
    {
      anchor: 'review-body',
      text: '<button(class title role data-key) li() p() span(class aria-hidden) span(class) strong() ul()> Good work. A leaning door Press here or read the manual. ☑ Doors ☐ Windows',
    },
  ),
];

const READING: readonly Scene[] = [
  scene('a pull request is reviewed', { pull: 41 }, '2 / 10 viewed'),
  scene(
    'the files are fetched',
    { pull: 41, fetching: 'never-ends' },
    'Reading…',
  ),
  scene(
    'the commits come after the files',
    { pull: 41, commitsLast: true, presses: [FOLD] },
    // The last commit, and right behind it how many of the files were viewed.
    '3d Changes · all 2 / 10 viewed',
  ),
  scene(
    'the files could not be fetched',
    { pull: 41, fetching: 'fails' },
    '0 / 10 viewed',
  ),
  scene(
    'a server that knows of no viewed files',
    { pull: 41, isOlderServer: true },
    '· all 10 files',
  ),
  scene(
    'every kind of change',
    { list: CLOSED, pull: 12, presses: [FOLD] },
    'measure.sh',
  ),
  scene(
    'tests and docs are hidden',
    { pull: 41, presses: [FOLD, 'Viewed hinge.ts', 'Tests', 'Docs'] },
    '4 files hidden',
  ),
  scene(
    'comments alone are hidden',
    { pull: 41, presses: [FOLD, 'Comments'] },
    '1 file hidden',
  ),
  scene(
    'the files of one commit',
    { pull: 41, presses: [FOLD, 'Find the hinges of an open door'] },
    '· a7c41e0',
  ),
  scene(
    'a comment waits',
    {
      ...{ pull: 41, opened: { path: HINGE }, commented: COMMENTED },
      presses: ['Viewed hinge.ts', 'Viewed Door.ts'],
    },
    '1 comment',
  ),
  scene(
    'the review is finished',
    {
      ...{ pull: 41, opened: { path: HINGE }, commented: COMMENTED },
      presses: [FOLD, 'Viewed hinge.ts', 'Finish Review'],
    },
    'Send to GitHub',
  ),
  scene('214 files and a long description', { pull: 58 }, 'Step 14'),
  scene(
    'a box is ticked by a key',
    {
      pull: 41,
      presses: [FOLD, 'Viewed Door.ts', 'key ArrowDown', 'key Space'],
    },
    'Viewed 2',
  ),
  scene(
    'the next commit by a key',
    {
      pull: 41,
      presses: [FOLD, 'Find the hinges of an open door', 'key ]', 'lean.ts'],
    },
    '· 5d1b9f2',
  ),
  scene(
    'the commits are folded',
    {
      pull: 41,
      presses: [FOLD, 'Tell in the manual how a door is measured', 'Commits 4'],
    },
    '· 9e03a6c Tell in the manual',
  ),
  scene(
    'back at the commit that was picked',
    {
      pull: 41,
      presses: [
        ...[FOLD, 'Find the hinges of an open door'],
        ...['Pull requests', 'Start Review', 'focus is Pull requests'],
      ],
    },
    '· a7c41e0',
  ),
  scene(
    'what was viewed is hidden',
    { pull: 41, presses: [FOLD, 'Viewed Door.ts', 'Viewed'] },
    '3 files hidden',
  ),
  scene(
    'the files at their end',
    { pull: 58, presses: ['doors.md', 'key End', 'drawn within 16 ms'] },
    '9 / 214 viewed',
  ),
  scene(
    'as many files as GitHub tells of',
    {
      ...{ hasLargest: true, pull: 60 },
      presses: ['drawn within 200 ms'],
    },
    '9 / 3000 viewed',
  ),
  scene(
    'the files are scrolled while something comes',
    {
      ...{ hasLargest: true, pull: 60 },
      presses: ['scroll .files on by 4000 while told again'],
    },
    '9 / 3000 viewed',
  ),
  scene(
    'the bar of the files is dragged while the commits go',
    { pull: 58, presses: ['drag the bar of .files while told no commits'] },
    { anchor: 'review', text: 'Move part 6 of 6', isAbsent: true },
  ),
  scene(
    'the bar of the files is dragged while something comes',
    {
      ...{ hasLargest: true, pull: 60 },
      presses: ['drag the bar of .files while told again'],
    },
    '9 / 3000 viewed',
  ),
  scene(
    'the other parts are scrolled while something comes',
    {
      ...{ pull: 58 },
      presses: [
        'scroll .scrolls on by 60 while told again',
        'scroll .commits on by 30 while told again',
      ],
    },
    'Move part 6 of 6',
  ),
  scene(
    'a box is pressed that came in a scroll with the files of another commit',
    {
      ...{ pull: 58 },
      presses: [
        'focus on Pull requests',
        'scroll .files on by 2000, told another head, press the box of a row that comes',
        'ticked for the commit in sight',
      ],
    },
    'viewed',
  ),
  scene(
    'a file is pressed that came in a scroll after its commit had gone',
    {
      ...{ pull: 58 },
      presses: [
        ...['Move part 3 of 6', 'told again'],
        'scroll .files on by 700, told no commits, press a row that comes',
        'opened for a commit',
      ],
    },
    'viewed',
  ),
  scene(
    'the branch is checked out during a scroll',
    {
      ...{ pull: 58 },
      presses: [
        'focus on Pull requests',
        'scroll .files on by 2000, told the arrival',
        'the line of the branch lights up',
      ],
    },
    'Back to main',
  ),
  scene(
    'a long line in the description stays where it was scrolled to',
    {
      ...{ list: ALL_OPEN, pull: 39 },
      presses: ['scroll .body pre aside by 40, told again'],
    },
    'plumb measure',
  ),
  scene(
    'the files are scrolled while the commits go',
    { pull: 58, presses: ['scroll .files on by 1500 while told no commits'] },
    // What came meanwhile is drawn once the scroll has ended.
    { anchor: 'review', text: 'Move part 6 of 6', isAbsent: true },
  ),
  scene(
    'the description is made higher',
    { pull: 58, presses: ['drag Height of the description by 90'] },
    'Step 14',
  ),
  scene(
    'new commits while a comment waits',
    { pull: 41, commented: COMMENTED, refreshed: 'new-commits' },
    'New commits on GitHub. Send or delete your comments to see them.',
  ),
  scene(
    'a review of older commits is finished',
    {
      ...{ pull: 41, commented: COMMENTED, refreshed: 'new-commits' },
      presses: [FOLD, 'Viewed hinge.ts', 'Finish Review', 'Approve'],
    },
    'viewed marks are not sent. Your approval is not for the newer commits.',
  ),
  scene(
    'a refresh that failed',
    { pull: 41, refreshed: 'no-answer' },
    'Try Again',
  ),
  scene(
    'files of which GitHub was not asked',
    { pull: 41, isCutShort: true, presses: [FOLD] },
    'Viewed marks and comments could not be read for some files',
  ),
  scene(
    'a file is ticked of which GitHub has not told',
    {
      ...{ pull: 41, isCutShort: true },
      presses: [FOLD, 'Viewed byEye.ts', 'Viewed readWall.ts'],
    },
    'Viewed 2',
  ),
  scene(
    'a folder is ticked before GitHub has told of all files',
    { pull: 41, isCutShort: true, presses: [FOLD, 'Viewed src'] },
    '8 / 8',
  ),
  scene(
    'the branch of a pull request is switched to',
    { pull: 41, presses: [FOLD, SWITCH, `focus is ${ON}`] },
    'Pull requests On feature/doors Back to main Measure doors as well as walls',
  ),
  scene(
    'the branch of a pull request is switched to from another one',
    { pull: 41, checkedOut: 'fix/roof', presses: [FOLD, SWITCH] },
    'On feature/doors Back to fix/roof',
  ),
  scene(
    'the branch of a pull request is switched to from a commit',
    {
      pull: 41,
      detachedAt: 'c7e8077'.padEnd(40, '0'),
      presses: [FOLD, SWITCH],
    },
    'On feature/doors Back to c7e8077',
  ),
  scene(
    'long names of the branch of a pull request',
    {
      ...{ pull: 58, checkedOut: 'feature/measure-every-wall-of-a-house' },
      presses: ['Switch to “refactor/folders-for-every-measure”'],
    },
    'On refactor/folders-for-every-measure Back to',
  ),
  scene(
    'long names of the branch of a pull request in the narrowest side bar',
    {
      ...{ pull: 58, checkedOut: 'feature/measure-every-wall-of-a-house' },
      presses: ['Switch to “refactor/folders-for-every-measure”'],
    },
    {
      anchor: 'review-narrow',
      text: 'On: whole, refactor/folders-for-every-measure: cut, Back to: whole, feature/measure-every-wall-of-a-house: cut, the button stands below, no name is covered',
    },
  ),
  scene(
    'the branch of a pull request is switched to in a wider side bar',
    {
      ...{ list: ALL_OPEN, pull: 39 },
      presses: ['side bar of 370', 'Switch to “2.0.0/new-doors”'],
    },
    'Pull requests On 2.0.0/new-doors Back to main Read a laser',
  ),
  scene(
    'back from the branch of a pull request',
    {
      pull: 41,
      presses: [
        ...[FOLD, SWITCH, 'focus on Back to “main”', 'key Enter'],
        `focus is ${SWITCH}`,
      ],
    },
    SWITCH,
  ),
  scene(
    'the keys stay with the branch of a pull request once there is no way back',
    {
      ...{ pull: 41, switching: 'way-back-gone' },
      presses: [
        ...[FOLD, SWITCH, 'focus on Back to “main”', 'key Enter'],
        // The next press must not leave the review, nor do anything.
        ...[`focus is ${ON}`, 'key Enter'],
      ],
    },
    'On feature/doors Not switched. The branch is no longer there.',
  ),
  scene(
    'git is at the branch of a pull request in the narrowest side bar',
    {
      ...{ pull: 58, switching: 'never-ends' },
      presses: ['Switch to “refactor/folders-for-every-measure”'],
    },
    {
      anchor: 'review-narrow',
      text: 'Switching to: whole, refactor/folders-for-every-measure: cut, the button stands beside, no name is covered',
    },
  ),
  scene(
    'on the branch of a pull request already',
    { pull: 41, checkedOut: 'feature/doors', presses: [FOLD] },
    `${ON} (disabled)`,
  ),
  scene(
    'git is at the branch of a pull request',
    { pull: 41, switching: 'never-ends', presses: [FOLD, SWITCH] },
    'Switching to “feature/doors” (disabled) Stop switching to “feature/doors”',
  ),
  scene(
    'the branch of a pull request is stopped by the keys',
    {
      ...{ pull: 41, switching: 'never-ends' },
      presses: [
        ...[FOLD, SWITCH, 'focus is Switching to “feature/doors”'],
        ...['focus on Stop switching to “feature/doors”', 'key Enter'],
        `focus is ${SWITCH}`,
      ],
    },
    SWITCH,
  ),
  scene(
    'git refuses the branch of a pull request',
    { pull: 41, switching: 'refused', presses: [FOLD, SWITCH] },
    'Not switched. Git: error: Your local changes',
  ),
  scene(
    'a tick stays with the branch of a pull request',
    { pull: 41, presses: [FOLD, 'Viewed hinge.ts', SWITCH] },
    '3 / 10 viewed',
  ),
  scene(
    'only a message waits',
    {
      pull: 41,
      // The files are there first: what is drawn for them would name the message as well.
      presses: [
        ...[FOLD, 'focus on Viewed'],
        ...['Finish Review', 'Message', 'type Well done'],
      ],
    },
    'Not sent yet',
  ),
  scene(
    'a letter is put together while the files come',
    { pull: 41, presses: ['Finish Review', 'Message', 'compose 한'] },
    '[한]',
  ),
  scene(
    'the cursor stays in the message while the files come',
    {
      pull: 41,
      presses: [
        ...['Finish Review', 'Message', 'type done', 'key Home'],
        ...['drawn within 200 ms', 'type Well '],
      ],
    },
    '[Well done]',
  ),
  scene(
    'only an approval waits',
    { pull: 41, presses: [FOLD, 'Finish Review', 'Approve'] },
    'Approval',
  ),
  scene(
    'a message that was begun is there again',
    {
      list: ALL_OPEN,
      presses: [
        ...['press twice Measure doors as well as walls', 'Finish Review'],
        ...['Message', 'type The left side is missing', 'Pull requests'],
        ...['press twice Read a laser, also through a window'],
        ...['Pull requests', 'press twice Measure doors as well as walls'],
      ],
    },
    'The left side is missing',
  ),
  scene(
    'one key goes on to the files',
    {
      pull: 41,
      presses: [
        ...[FOLD, 'focus on Viewed'],
        ...['key Tab', 'key ArrowDown', 'key Space'],
      ],
    },
    '3 / 10 viewed',
  ),
  scene(
    'and back to the commits',
    {
      pull: 41,
      presses: [
        ...[FOLD, 'focus on Changes · all 2 / 10 viewed'],
        // The edge between the two parts comes first.
        ...['key Shift+Tab', 'key Shift+Tab', 'key ArrowDown', 'key Enter'],
      ],
    },
    '· a7c41e0',
  ),
  scene(
    'little room for all parts',
    { pull: 58, presses: ['Finish Review'] },
    'Send to GitHub',
  ),
  scene(
    'the files are folded',
    { pull: 58, presses: ['Changes · all 9 / 214 viewed'] },
    '9 / 214 viewed',
  ),
];

/** A comment, a tick and an approval are sent. */
const SENT: Pick<ReviewCase, 'commented' | 'opened' | 'presses' | 'pull'> = {
  ...{ pull: 41, opened: { path: HINGE }, commented: COMMENTED },
  presses: [
    ...[FOLD, 'Viewed hinge.ts', 'Finish Review', 'Message'],
    ...['type Well measured', 'Approve', 'Send to GitHub'],
  ],
};
const MARKED = [FOLD, 'Viewed hinge.ts', 'Finish Review', 'Send to GitHub'];

const SENDING: readonly Scene[] = [
  scene(
    'all of it was sent',
    SENT,
    'Sent to GitHub: review · 1 viewed mark Nothing to send yet',
  ),
  scene(
    'only viewed files were sent',
    { pull: 41, presses: MARKED },
    'Sent to GitHub: 1 viewed mark Nothing to send yet',
  ),
  scene(
    'a review is on its way',
    { ...SENT, sending: 'never-ends' },
    'Sending… Viewed 1 · 1 comment · message · approval',
  ),
  scene(
    'new commits came before it was sent',
    { ...SENT, sending: 'new-commits' },
    'Sent to GitHub: review of a41a41a New commits came, which are shown now. 1 viewed mark was not sent. Not sent yet Viewed 1 ',
  ),
  scene(
    'viewed files are not sent for new commits',
    { pull: 41, presses: MARKED, sending: 'new-commits' },
    'Nothing was sent. New commits came, which are shown now. 1 viewed mark was not sent.',
  ),
  scene(
    'GitHub refuses a review',
    { ...SENT, sending: 'refused' },
    'GitHub refused: Pull request review thread line must be part of the diff',
  ),
  scene(
    'only a part was sent',
    { ...SENT, sending: 'marks-refused' },
    'Sent to GitHub: review GitHub refused: Could not mark the file as viewed',
  ),
  scene(
    'no answer comes to a review',
    { ...SENT, sending: 'no-answer' },
    'Send it again from 12:01 PM.',
  ),
  scene(
    'another window may still send a review',
    { ...SENT, sending: 'waits' },
    'Send it again from 12:01 PM.',
  ),
  scene(
    'a message is as long as it can be',
    {
      pull: 41,
      presses: [
        ...[FOLD, 'Finish Review', 'Message'],
        `compose ${'measured '.repeat(7_300)}`,
      ],
    },
    'This is as long as a message on GitHub can be',
  ),
  scene(
    'a sign-in is needed to send',
    { ...SENT, sending: 'needs-sign-in' },
    'Sign In to GitHub…',
  ),
  scene(
    'back at a review that is still on its way',
    {
      ...SENT,
      sending: 'never-ends',
      presses: [...(SENT.presses ?? []), ...BACK_AND_FORTH],
    },
    'Sending… Viewed 1 · 1 comment · message · approval',
  ),
  scene(
    'a review arrives after its page was left and shown again',
    {
      ...SENT,
      sending: 'when-told',
      presses: [
        ...[...(SENT.presses ?? []), ...BACK_AND_FORTH],
        'key Control+Alt+g',
      ],
    },
    'Sent to GitHub: review · 1 viewed mark Nothing to send yet',
  ),
];

const IN_FOLDERS: readonly Scene[] = [
  scene(
    'a tree of deep folders',
    { ...DEEP, presses: [FOLD] },
    'parseFloorDrawing.test.ts',
  ),
  scene(
    'a folder is folded',
    { ...DEEP, presses: [FOLD, 'reading', 'key ArrowLeft'] },
    'features/drawings',
  ),
  scene(
    'the files as a list',
    { ...DEEP, presses: [FOLD, 'View as List'] },
    'packages/house-app/src/features',
  ),
  scene(
    'the tree of one commit',
    { ...DEEP, presses: [FOLD, 'Read walls and stairs'] },
    'groundFloorWithTwoStairs.json',
  ),
  scene(
    'no folder is left empty',
    { ...DEEP, presses: [FOLD, 'Tests', 'Docs'] },
    '3 files hidden',
  ),
  scene(
    'a folder is ticked with all below it',
    { ...DEEP, presses: [FOLD, DRAWINGS] },
    '9 / 13 viewed',
  ),
  scene(
    'a folder that is viewed is let go of',
    { ...DEEP, presses: [FOLD, DRAWINGS, DRAWINGS] },
    '1 / 13 viewed',
  ),
  scene(
    'a folder is ticked by a key while it is folded',
    { ...DEEP, presses: [FOLD, 'features/drawings', 'key Space'] },
    '9 / 13 viewed',
  ),
  scene(
    'a folder leaves what is hidden as it is',
    { ...DEEP, presses: [FOLD, 'Tests', DRAWINGS] },
    '7 / 13 viewed',
  ),
];

/** The buttons at the top right of a comparison while comments are left out. */
const [LEAVE_OUT, SHOW] = [
  'Compare Code Only, Without Comments',
  'Compare With Comments',
];
const CODE_ONLY = { pull: 41, codeOnlyFrom: HINGE } as const;
/** One with more files than are opened at once, of which some are open. */
const LARGE = { hasLargest: true, pull: 60, opened: 'all' } as const;
const [PREVIOUS, NEXT] = ['Open Previous 1,000 Files', 'Open Next 1,000 Files'];
/** The buttons at the top right of a tab that lacks files. */
const PAGES: readonly Scene[] = [
  scene('the first thousand of many files', LARGE, {
    ...{ anchor: 'changes', text: '#60 · 1–1,000 of 3,000 · Give every house' },
  }),
  scene('no files are before the first thousand', LARGE, {
    ...{ anchor: 'editor-buttons', text: PREVIOUS, isAbsent: true },
  }),
  {
    ...scene('the next thousand files', LARGE, {
      ...{
        anchor: 'changes',
        text: '#60 · 1,001–2,000 of 3,000 · Give every house',
      },
    }),
    press: `editor button: ${NEXT}`,
  },
  {
    ...scene('files are before and after the second thousand', LARGE, {
      ...{ anchor: 'editor-buttons', text: `${PREVIOUS}\n${NEXT}` },
    }),
    press: `editor button: ${NEXT}`,
  },
];
/** The buttons above the reviewer, which tell what became of a press. */
const ANSWERING: readonly Scene[] = [
  {
    ...scene(
      'refresh turns while the list is read',
      { listing: 'never-ends' },
      { anchor: 'view-buttons', text: 'Refresh: turning on a still ground' },
    ),
    press: 'view button: Refresh',
  },
  {
    ...scene(
      'refresh has a check once the list was read',
      {},
      { anchor: 'view-buttons', text: 'Refresh: check on a still ground' },
    ),
    press: 'view button: Refresh',
  },
  {
    ...scene(
      'all changes turn before many files are opened',
      { pull: 58 },
      {
        anchor: 'view-buttons',
        text: 'Open All Changes: turning on a still ground',
      },
    ),
    press: 'view button: Open All Changes',
  },
];
const OPENED: readonly Scene[] = [
  scene(
    'the next file has no comments either',
    { ...CODE_ONLY, opened: { path: 'src/walls/lean/lean.ts' } },
    { anchor: 'compared', text: 'src/walls/lean/lean.ts without comments' },
  ),
  scene(
    'a file that is pressed in the list has none, and its row is marked',
    { ...CODE_ONLY, presses: [FOLD, 'lean.ts'] },
    { anchor: 'compared', text: 'src/walls/lean/lean.ts without comments' },
  ),
  scene(
    'a comment on a line that is left out',
    { ...CODE_ONLY, commented: { ...COMMENTED, line: 4 } },
    { anchor: 'comment-boxes', text: 'line 4, which is left out here' },
  ),
  scene(
    'code only is on where nothing is left out',
    { ...CODE_ONLY, opened: { path: 'src/doors/hinge.test.ts' } },
    { anchor: 'editor-buttons', text: SHOW },
  ),
  {
    ...scene(
      'code only is turned off there',
      { ...CODE_ONLY, opened: { path: 'src/doors/hinge.test.ts' } },
      { anchor: 'editor-buttons', text: LEAVE_OUT },
    ),
    press: `editor button: ${SHOW}`,
  },
  scene(
    'comments can be left out in a language that is not judged',
    { pull: 41, opened: { path: 'README.md' } },
    { anchor: 'editor-buttons', text: LEAVE_OUT },
  ),
  {
    ...scene(
      'code only is turned on in a language that is not judged',
      { pull: 41, opened: { path: 'README.md' } },
      { anchor: 'editor-buttons', text: SHOW },
    ),
    press: `editor button: ${LEAVE_OUT}`,
  },
  scene(
    'a file of a pull request',
    { list: CLOSED, pull: 12, opened: { path: HINGE } },
    { anchor: 'compared', text: `${HINGE} (b2b2b2b ↔ a7a7a7a)` },
  ),
  scene(
    'a file whose comments changed',
    { list: CLOSED, pull: 12, opened: { path: 'src/lean.ts' } },
    { anchor: 'compared', text: 'comments only' },
  ),
  scene(
    'all files at once',
    { list: CLOSED, pull: 12, opened: 'all' },
    { anchor: 'changes', text: '#12 Measure doors' },
  ),
];

/** The reviewer of pull requests, which is the product's own over made-up answers. */
export const REVIEW_SCENES: readonly Scene[] = [
  ...[
    ...CHOOSING,
    ...READING,
    ...SENDING,
    ...IN_FOLDERS,
    ...ANSWERING,
    ...PAGES,
    ...OPENED,
  ],
];
