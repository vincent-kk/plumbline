import {
  CIRCUMSTANCE_TRACES,
  GRADE_TRACES,
} from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import { HOSTILE_TEXTS } from '@plumbline/core/src/__tests__/helpers/hostileTexts';
import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import type { PullDetail } from '@plumbline/core/src/tools/pr-trace/types/pullTrace';
import { NOW, OWN_EMAIL, type CastName } from '../world/cast';
import { SHOWN_FIGURE, SHOWN_SAMPLE, SAMPLE_PICTURE } from '../world/pictures';
import type { World } from '../world/world';
import { withLean } from './rows';
import type { Scene } from './scene';

const DAY = 86_400;
const { confirmed } = GRADE_TRACES;
const pageOf = (number: number) => `${confirmed.repositoryUrl}/pull/${number}`;

const MERGED: PullDetail = {
  number: 12,
  url: pageOf(12),
  title: 'Measure walls from the bottom up',
  state: 'merged',
  at: NOW - 2 * DAY,
};
const OPEN: PullDetail = {
  number: 9,
  url: pageOf(9),
  title: 'Walls that lean the other way read as straight',
  state: 'open',
  at: NOW - 40 * DAY,
};
const CLOSED: PullDetail = {
  number: 7,
  url: pageOf(7),
  title: 'Turn the drawing of the manual round',
  state: 'closed',
  at: NOW - 60 * DAY,
};
const told = (...pulls: PullDetail[]): PullTrace => ({ ...confirmed, pulls });

/** The most a closed hover may hold: a title of two lines and everything below it. */
const EVERYTHING: Partial<World> = {
  picture: SAMPLE_PICTURE,
  pull: told(
    MERGED,
    {
      ...OPEN,
      title:
        'Walls that lean the other way read as straight when they are measured from a floor that is not level itself',
    },
    CLOSED,
  ),
  lineDiff: {
    removed:
      '    const offset = wall.bottom - wall.top; // the wrong way round for a wall that leans right',
    added:
      '    const offset = wall.top - wall.bottom; // positive when the top of the wall leans right',
  },
};

/** The last tool is in reach by its name, which also tells that the whole hover is there. */
const TOOLS = { anchor: 'hover-names', text: 'Copy Commit ID":' } as const;

const hover = (
  title: string,
  of: CastName,
  world: Partial<World>,
  more: Partial<Scene> = {},
): Scene => ({
  title: `Hover: ${title}`,
  world: { rows: withLean({ of }), pull: told(MERGED, OPEN), ...world },
  pose: 'hover',
  expect: { ...TOOLS, isTidy: true },
  ...more,
});

/**
 * Texts that could draw an image, a link, an icon or a tag, in every place a text of somebody else
 * has. The check reads where each link and image leads, whatever a scene expects.
 */
const HOSTILE = (['hostile', 'hostileLink', 'hostileIcon'] as const).map(
  (of, at) => {
    const [first = '', second = '', third = ''] = HOSTILE_TEXTS.slice(3 * at);
    return hover(
      `texts that try to be more, ${at + 1}`,
      of,
      {
        pull: told(
          // The commit has the first text as well, and the same title would not be drawn.
          { ...MERGED, title: `B ${first}` },
          { ...MERGED, title: second, number: 9 },
          { ...MERGED, title: third, number: 7 },
        ),
        lineDiff: { removed: first, added: third },
      },
      { expect: { anchor: 'hover-tips', text: first, isTidy: true } },
    );
  },
);

/** The other buttons of the hover, and what each must open by its name. */
const BUTTONS = [
  // Its text is the id; the tooltip has the name.
  ['b2b2b2b', 'changes', 'b2b2b2b Measure the lean from'],
  ['Compare with Previous Change', 'document', 'wall.bottom - wall.top'],
  ['Show in Graph', 'message', 'goes to the commit in the graph'],
  ['File History', 'list', 'Ann Example, 3 days ago'],
  [
    'Open Commit on GitHub',
    'browser',
    `${confirmed.repositoryUrl}/commit/b2b2`,
  ],
  ['#12', 'browser', MERGED.url],
  ['read as straight', 'browser', OPEN.url],
] as const;

/** The card of the hover in the states that decide its layout, and its buttons. */
export const HOVER_SCENES: readonly Scene[] = [
  hover('everything at once', 'twoLines', EVERYTHING),
  ...[14, 16].map((size) =>
    hover(`everything in letters of ${size}`, 'twoLines', EVERYTHING, {
      settings: { 'editor.fontSize': size },
    }),
  ),
  hover('two pull requests', 'explained', {}),
  hover(
    'a pull request with the title of the commit',
    'explained',
    {
      pull: told(
        { ...MERGED, title: 'Measure the lean from the bottom' },
        OPEN,
        CLOSED,
      ),
    },
    {
      expect: {
        anchor: 'hover',
        text: '#12merged 2 days ago',
        isTidy: true,
      },
    },
  ),
  hover(
    'with a picture of the author',
    'explained',
    { picture: SAMPLE_PICTURE },
    { expect: { anchor: 'picture', text: SHOWN_SAMPLE, isTidy: true } },
  ),
  hover(
    'with the figure for a picture that is not there',
    'explained',
    {},
    { expect: { anchor: 'picture', text: SHOWN_FIGURE, isTidy: true } },
  ),
  hover('a message in Korean', 'korean', {}),
  hover('a message without spaces', 'unspaced', {}),
  hover(
    'your own commit',
    'plumb',
    { userEmail: OWN_EMAIL },
    {
      expect: { anchor: 'hover', text: 'Cho Placeholder (You)', isTidy: true },
    },
  ),
  hover('no message below the title', 'lean', {}),
  hover('a title without the number', 'unnumbered', {}),
  hover('an author with a very long name', 'longName', {}),
  hover(
    'a text somebody else wrote',
    'foreign',
    {
      pull: told({
        ...MERGED,
        title: 'Titles with "quotes", <i>tags</i> and `code`',
      }),
    },
    {
      expect: {
        anchor: 'hover',
        text: 'Fix <b>#12</b>, plumb/level#3 and $(flame) [here](command:x)',
        isTidy: true,
      },
    },
  ),
  hover(
    'icons in the title of a pull request stay text',
    'explained',
    { pull: told({ ...MERGED, title: 'x $(alert) $(verified) Confirmed' }) },
    {
      expect: {
        anchor: 'hover-tips',
        text: 'x $(alert) $(verified) Confirmed',
        isTidy: true,
      },
    },
  ),
  ...HOSTILE,
  hover('a very long title', 'longTitle', {}),
  hover(
    'a very long title, press Show all',
    'longTitle',
    {},
    {
      press: 'Show all',
      expect: { anchor: 'hover-names', text: 'Show less' },
    },
  ),
  hover('the title of the pull request is not known yet', 'explained', {
    pull: confirmed,
  }),
  hover('a sign-in is needed', 'explained', {
    pull: CIRCUMSTANCE_TRACES['auth-required'],
  }),
  hover(
    'without a place for the picture',
    'explained',
    {},
    { settings: { 'plumbline.hover.showAuthorPicture': false } },
  ),
  hover(
    'press Show all',
    'paragraphs',
    {},
    {
      press: 'Show all',
      expect: { anchor: 'hover-names', text: 'Paragraph 6' },
    },
  ),
  hover(
    'press Show all in the card of the status bar',
    'paragraphs',
    {},
    {
      press: 'item card: Show all',
      expect: { anchor: 'hover-names', text: 'Paragraph 6' },
    },
  ),
  hover('press 2 more', 'twoLines', EVERYTHING, {
    settings: { 'editor.fontSize': 14 },
    press: '2 more',
    expect: { anchor: 'hover-names', text: 'Show fewer' },
  }),
  hover(
    'press Copy Commit ID',
    'explained',
    {},
    {
      press: 'Copy Commit ID',
      expect: { anchor: 'status-bar', text: 'Copied the commit ID a7a7a7a' },
    },
  ),
  ...BUTTONS.map(([press, anchor, text = '']) =>
    hover(`press ${press}`, 'lean', {}, { press, expect: { anchor, text } }),
  ),
  hover(
    'press the commit a message names',
    'foreign',
    {},
    {
      press: 'a1a1a1a',
      expect: { anchor: 'changes', text: 'a1a1a1a ' },
    },
  ),
];
