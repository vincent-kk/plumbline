import { HOSTILE_TEXTS } from '@plumbline/tools/src/__tests__/helpers/hostileTexts';
import {
  CIRCUMSTANCE_TRACES,
  GRADE_TRACES,
} from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import type { CommitFile } from '@plumbline/tools/blame-engine/history';
import type {
  PullDetail,
  PullTrace,
} from '@plumbline/tools/src/pr-trace/types/pullTrace';
import { NOW, OWN_EMAIL } from '../world/cast';
import {
  LOST_PICTURE,
  SHOWN_FIGURE,
  SHOWN_SAMPLE,
  SAMPLE_PICTURE,
} from '../world/pictures';
import type { Row, World } from '../world/world';
import { USUAL, withLean } from './rows';
import type { Scene } from './scene';

const DAY = 86_400;
const UPSTREAM = 'https://github.com/o/upstream';
const { confirmed } = GRADE_TRACES;
const pull = (
  number: number,
  title: string,
  more: Partial<PullDetail> = {},
): PullDetail => ({
  number,
  url: `${confirmed.repositoryUrl}/pull/${number}`,
  title,
  state: 'merged',
  at: NOW - 2 * DAY,
  ...more,
});
const MERGED = pull(12, 'Measure walls from the bottom up');
const OPEN = pull(9, 'Walls that lean the other way read as straight', {
  state: 'open',
  at: NOW - 40 * DAY,
});
const told = (...pulls: PullDetail[]): PullTrace => ({ ...confirmed, pulls });
const STATUSES = [
  'modified',
  'modified',
  'added',
  'deleted',
  'renamed',
] as const;
const FILES = STATUSES.map((status, at): CommitFile => ({
  status,
  path: `src/${at}.ts`,
  oldMode: '100644',
  newMode: '100644',
  oldId: '',
  newId: '',
}));

const commitDetails = (
  title: string,
  of: Row['of'],
  text: string,
  world: Partial<World> = {},
  more: Partial<Scene> = {},
): Scene => ({
  title: `Commit Details: ${title}`,
  world: {
    rows: withLean({ of }),
    pull: told(MERGED, OPEN),
    picture: SAMPLE_PICTURE,
    files: { files: FILES },
    ...world,
  },
  pose: 'side-bar',
  expect: { anchor: 'commit-details', text },
  ...more,
});

/** Texts of others in every place they have, and what must not become of them. */
const HOSTILE = (['hostile', 'hostileLink', 'hostileIcon'] as const).map(
  (of, at) =>
    commitDetails(
      `texts that try to be more, ${at + 1}`,
      of,
      HOSTILE_TEXTS[3 * at] ?? '',
      {
        pull: told(
          ...HOSTILE_TEXTS.slice(3 * at, 3 * at + 3).map((title, number) =>
            // One of them is the title of the commit, which would not be drawn twice.
            pull(number + 1, `B ${title}`),
          ),
        ),
      },
    ),
);

/** `Commit Details` in the states of a line, and what its buttons open. */
export const COMMIT_DETAILS_SCENES: readonly Scene[] = [
  commitDetails(
    'a merged pull request',
    'explained',
    'Measure walls from the bottom up',
  ),
  commitDetails(
    'the end of a shallow clone, whose line can be older',
    'lean',
    'This clone ends at this commit, so the line can be older',
    {
      ...{ cloneEnd: 'lean', pull: told(MERGED) },
      files: { files: FILES, total: FILES.length, parentIsMissing: true },
    },
  ),
  commitDetails(
    'nothing moves when the font of the icons comes',
    'explained',
    '',
    {},
    {
      expect: { anchor: 'commit-details-icons', text: 'icons: nothing moves' },
    },
  ),
  commitDetails(
    'what a screen reader is told',
    'explained',
    '1 renamed',
    {},
    {
      expect: { anchor: 'commit-details-names', text: 'img "1 renamed"' },
    },
  ),
  commitDetails(
    'what the Tab key reaches',
    'explained',
    '',
    {},
    {
      expect: {
        anchor: 'commit-details-tabs',
        text: '#12\n#12\n#9\nShow all\na7a7a7a\nCopy Commit ID\nShow in Graph\nOpen Commit on GitHub\nMeasure walls from the bottom up\nReview Changes #12\nWalls that lean the other way read as straight\nReview Changes #9',
      },
    },
  ),
  commitDetails(
    'a pull request with the title of the commit',
    'explained',
    '#12\nmerged 2 days ago',
    {
      pull: told(pull(12, 'Measure the lean from the bottom'), OPEN),
    },
  ),
  commitDetails(
    'numbers alone in the narrowest side bar',
    'lean',
    '',
    {
      pull: {
        ...told(
          pull(12, 'Measure the lean from the bottom'),
          pull(9, 'Measure the lean from the bottom', { at: undefined }),
        ),
        grade: 'unconfirmed',
      },
    },
    {
      expect: {
        anchor: 'commit-details-narrow',
        text: '#12: below, clear\n#9: below, clear, 2 buttons in one line',
      },
    },
  ),
  commitDetails(
    'an open pull request can be looked up again beside its state',
    'lean',
    '',
    {
      pull: {
        ...told(
          pull(42, 'Measure the lean from the bottom', { state: 'open' }),
        ),
        grade: 'unconfirmed',
      },
    },
    {
      expect: {
        anchor: 'commit-details-narrow',
        text: '#42: below, clear, 2 buttons in one line',
      },
    },
  ),
  commitDetails('no message and no pull request', 'lean', 'No pull request', {
    pull: GRADE_TRACES.none,
  }),
  commitDetails('your own commit', 'plumb', 'Cho Placeholder (You)', {
    userEmail: OWN_EMAIL,
  }),
  commitDetails(
    'with a picture of the author',
    'lean',
    '',
    {},
    { expect: { anchor: 'picture', text: SHOWN_SAMPLE } },
  ),
  commitDetails(
    'with a picture that cannot be loaded',
    'lean',
    '',
    { picture: LOST_PICTURE },
    { expect: { anchor: 'picture', text: SHOWN_FIGURE } },
  ),
  commitDetails(
    'without a picture',
    'lean',
    'Ann Example',
    {},
    {
      settings: { 'plumbline.hover.showAuthorPicture': false },
    },
  ),
  commitDetails(
    'looking up is an icon alone',
    'lean',
    'Looking up',
    {
      pull: CIRCUMSTANCE_TRACES['looking-up'],
    },
    {
      expect: { anchor: 'commit-details', text: 'Looking up', isAbsent: true },
    },
  ),
  commitDetails(
    'a pull request of the upstream of a fork',
    'lean',
    'Review Changes #31',
    {
      pull: told(
        pull(31, 'Measure walls everywhere', { url: `${UPSTREAM}/pull/31` }),
      ),
      repositoryUrls: [confirmed.repositoryUrl ?? '', UPSTREAM],
    },
    { expect: { anchor: 'commit-details-names', text: 'Review Changes #31' } },
  ),
  commitDetails('a sign-in is needed', 'lean', 'Sign In to GitHub…', {
    pull: CIRCUMSTANCE_TRACES['auth-required'],
  }),
  commitDetails('more files than are counted', 'lean', '1,234 changed files', {
    files: { files: FILES, total: 1234 },
  }),
  commitDetails(
    'a line that is not committed',
    'uncommitted',
    'Not committed yet',
  ),
  commitDetails(
    'a slow blame says nothing',
    'lean',
    '',
    { arrives: 'never' },
    {
      expect: { anchor: 'side-bar', text: 'Loading', isAbsent: true },
    },
  ),
  ...HOSTILE,
  commitDetails(
    'press Show all',
    'paragraphs',
    'Show less',
    {},
    {
      press: 'Show all',
    },
  ),
  commitDetails(
    'press Copy Commit ID',
    'lean',
    '',
    {},
    {
      press: 'Copy Commit ID',
      expect: { anchor: 'status-bar', text: 'Copied the commit ID b2b2b2b' },
    },
  ),
  commitDetails(
    'a press while an answer comes',
    'lean',
    '',
    {},
    {
      press: 'Copy Commit ID while its piece comes',
      expect: { anchor: 'status-bar', text: 'Copied the commit ID b2b2b2b' },
    },
  ),
  commitDetails(
    'press the commit',
    'lean',
    '',
    {},
    {
      press: 'b2b2b2b',
      expect: { anchor: 'changes', text: 'b2b2b2b Measure the lean from' },
    },
  ),
  commitDetails(
    'press the commit a message names',
    'foreign',
    '',
    {},
    {
      press: 'a1a1a1a',
      expect: { anchor: 'changes', text: 'a1a1a1a ' },
    },
  ),
  commitDetails(
    'press the pull request',
    'lean',
    '',
    {},
    {
      press: '#12',
      expect: { anchor: 'browser', text: MERGED.url },
    },
  ),
  commitDetails(
    'press Review Changes',
    'lean',
    '',
    {},
    {
      press: 'Review Changes #12',
      expect: { anchor: 'message', text: 'reviewed in a scene of their own' },
    },
  ),
  commitDetails(
    'the cursor moves to another line',
    'lean',
    'Cho Placeholder',
    {
      rows: USUAL,
    },
    { thenClick: 'isPlumb' },
  ),
  commitDetails(
    'press Pin, then the cursor moves',
    'lean',
    'Ann Example',
    {
      rows: USUAL,
    },
    { press: 'Pin', thenClick: 'isPlumb' },
  ),
];
