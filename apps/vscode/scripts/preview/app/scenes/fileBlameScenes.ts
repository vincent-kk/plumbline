import type { FileBlameStyle } from '#vscode/features/blame/constants/fileBlame';
import { PALETTE } from '#vscode/tools/palette';
import { CAST } from '../world/cast';
import { SAMPLE_PICTURE } from '../world/pictures';
import type { Row } from '../world/world';
import { USUAL } from './rows';
import type { InEachTheme, Scene } from './scene';

const AGES: readonly Row[] = [
  { of: 'now', lines: 1 },
  { of: 'minutes', lines: 1 },
  { of: 'hours', lines: 1 },
  { of: 'yesterday', lines: 1 },
  { of: 'days', lines: 1 },
  { of: 'months', lines: 1 },
  { of: 'halfYear', lines: 1 },
  { of: 'year', lines: 1 },
  { of: 'years', lines: 1 },
  { of: 'uncommitted' },
];

/** The lines of `src/house.ts`: the commit changes at some lines and stays the same over others, blank and indented ones among them. */
const HOUSE: readonly Row[] = [
  { of: 'years', lines: 2 },
  { of: 'halfYear', lines: 1 },
  { of: 'years', lines: 1 },
  { of: 'almostYear', lines: 1 },
  { of: 'years', lines: 3 },
  { of: 'korean', lines: 1 },
  { of: 'halfYear', lines: 4 },
  { of: 'almostHour', lines: 1 },
  // One commit in two groups.
  { of: 'halfYear', lines: 1 },
  { of: 'halfYear', lines: 1 },
  { of: 'long', lines: 4 },
  { of: 'uncommitted', lines: 1 },
  { of: 'plumb' },
];

/** The lines of `src/walls.md`, long and empty ones, one of them not committed. */
const WALLS: readonly Row[] = [
  { of: 'wall', lines: 2 },
  { of: 'lean', lines: 4 },
  { of: 'uncommitted', lines: 1 },
  { of: 'plumb' },
];

/** The lines of `src/survey.ts`, which has a class of three long methods. The first and the last commit differ only in the title. */
const SURVEY: readonly Row[] = [
  { of: 'wall', lines: 60 },
  { of: 'lean', lines: 200 },
  { of: 'halfYear' },
];

/** The band of what is newest, in the colors of the product. */
const NEWEST_BAND: InEachTheme = {
  dark: PALETTE.dark.shades[0],
  light: PALETTE.light.shades[0],
  highContrast: PALETTE.highContrast.shades[0],
  highContrastLight: PALETTE.highContrastLight.shades[0],
};

const HOUSE_FILE = {
  world: {
    ...{ rows: HOUSE, fileBlameStyle: 'bandsAndCommits' },
    ...{ picture: SAMPLE_PICTURE, pictureOf: ['long', 'halfYear'] },
  },
  ...{ file: 'src/house.ts', line: 18, pose: 'file-blame' },
} as const satisfies Omit<Scene, 'expect' | 'title'>;
const WALLS_FILE = {
  world: { rows: WALLS, fileBlameStyle: 'bandsAndCommits' },
  ...{ file: 'src/walls.md', line: 3, pose: 'file-blame' },
} as const satisfies Omit<Scene, 'expect' | 'title'>;

/** The button at the top right, and that of the message where lines wrap. */
const SHOW_COMMITS = 'Show Commits in Blame Heatmap';
const NO_WRAP = 'Turn Off Word Wrap for Markdown';

/** One scene for each style; a new style without one does not compile. */
const STYLES: Readonly<Record<FileBlameStyle, Scene>> = {
  bands: {
    title: 'File blame: bands of age',
    world: { rows: AGES, fileBlameStyle: 'bands' },
    file: 'src/ages.ts',
    line: 1,
    pose: 'file-blame',
    expect: { anchor: 'bands', text: NEWEST_BAND },
  },
  bandsAndCommits: {
    ...HOUSE_FILE,
    title: 'File blame: the commits beside the code',
    expect: {
      anchor: 'commit-column',
      // The picture of the first author comes a moment later.
      text: '2 \n3 ^ 6 months ago | picture 12 | Change made half a year ago',
    },
  },
};

/** The page shows this theme whether the browser asks for dark or light. */
const themed = (theme: string) => ({
  'workbench.preferredDarkColorTheme': theme,
  'workbench.preferredLightColorTheme': theme,
});

/** Every age in a theme of each other kind; the text is the color of the oldest band. */
const THEMES: readonly Scene[] = [
  ['a light theme', 'Light 2026', PALETTE.light.shades[4]],
  ['high contrast', 'Default High Contrast', PALETTE.highContrast.shades[4]],
  [
    'light high contrast',
    'Default High Contrast Light',
    PALETTE.highContrastLight.shades[4],
  ],
].map(([name = '', theme = '', text = '']) => ({
  title: `File blame: bands of age in ${name}`,
  world: { rows: AGES, fileBlameStyle: 'bands' },
  file: 'src/ages.ts',
  line: 1,
  pose: 'file-blame',
  settings: themed(theme),
  expect: { anchor: 'bands', text },
}));

const AGES_FILE = { world: { rows: AGES }, file: 'src/ages.ts', line: 1 };
/** The list of the item in the status bar: what each choice leaves behind. */
const CHOICES: readonly Scene[] = [
  {
    ...AGES_FILE,
    title: 'Plumbline list: nothing is on',
    press: 'menu: ',
    expect: { anchor: 'list', text: 'Color every line by its age' },
  },
  {
    ...AGES_FILE,
    title: 'Plumbline list: the heatmap is on',
    pose: 'file-blame',
    press: 'menu: ',
    expect: { anchor: 'list', text: 'Blame Heatmapon' },
  },
  {
    ...AGES_FILE,
    title: 'Plumbline list: the heatmap was chosen',
    press: 'menu: Blame Heatmap',
    expect: { anchor: 'bands', text: '<svg' },
  },
  {
    ...AGES_FILE,
    title: 'Plumbline list: the heatmap was chosen again',
    pose: 'file-blame',
    press: 'menu: Blame Heatmap',
    expect: { anchor: 'bands', text: '', isAbsent: true },
  },
  {
    ...AGES_FILE,
    title: 'Plumbline list: each feature has one entry',
    press: 'menu: ',
    expect: {
      anchor: 'list',
      text: 'Pull Request Review',
    },
  },
  {
    ...AGES_FILE,
    title: 'Graph button: at the left of the status bar',
    expect: { anchor: 'status-bar', text: 'Graph' },
  },
  {
    ...AGES_FILE,
    title: 'File blame: the button at the top right shows the commits',
    pose: 'file-blame',
    press: 'editor button: Show Commits in Blame Heatmap',
    expect: {
      anchor: 'commit-column',
      text: 'figure 12 | Change made some months ago',
    },
  },
  {
    title: 'File blame: the button at the top right hides the commits',
    world: { rows: USUAL, fileBlameStyle: 'bandsAndCommits' },
    pose: 'file-blame',
    press: 'editor button: Hide Commits in Blame Heatmap',
    expect: { anchor: 'commit-column', text: '', isAbsent: true },
  },
  {
    ...AGES_FILE,
    title: 'File blame: turned on in the menu of a line number',
    press: 'line menu: Toggle Blame Heatmap',
    expect: { anchor: 'bands', text: '<svg' },
  },
];

/** Whole-file blame: its styles and themes, and what it shares the margin and the lines with. */
export const FILE_BLAME_SCENES: readonly Scene[] = [
  ...Object.values(STYLES),
  ...THEMES,
  ...CHOICES,
  {
    title: 'File blame: it stays on in the next file',
    world: { rows: AGES, fileBlameStyle: 'bandsAndCommits' },
    pose: 'file-blame',
    nextFile: 'src/ages.ts',
    expect: { anchor: 'commit-column', text: 'Change made some months ago' },
  },
  {
    ...AGES_FILE,
    title: 'File blame: a commit beside every line, every age',
    world: { rows: AGES, fileBlameStyle: 'bandsAndCommits' },
    pose: 'file-blame',
    expect: { anchor: 'commit-column', text: '| | Not committed yet' },
  },
  {
    ...HOUSE_FILE,
    title: 'File blame: the commits have the place of the text at the cursor',
    expect: { anchor: 'line-end', text: '', isAbsent: true },
  },
  ...(
    [
      [20, 'fix: measure … (#71)'],
      [80, CAST.long.summary],
    ] as const
  ).map(([letters, text]): Scene => ({
    ...HOUSE_FILE,
    title: `File blame: titles of ${letters} letters beside the code`,
    settings: { 'plumbline.fileBlame.titleWidth': letters },
    expect: { anchor: 'commit-column', text: `| ${text}` },
  })),
  // Code that stands lower beside a picture than elsewhere would be at two heights.
  ...(
    [
      ['usual letters', {}],
      ['letters of 16', { 'editor.fontSize': 16 }],
      ['lines close to each other', { 'editor.lineHeight': 1.1 }],
      ['Courier New', { 'editor.fontFamily': 'Courier New' }],
    ] as const
  ).map(([name, settings]): Scene => ({
    ...HOUSE_FILE,
    title: `File blame: the code beside the commits stands straight, ${name}`,
    settings,
    expect: { anchor: 'code-place', text: 'one place, one height' },
  })),
  ...(
    [
      ['stand with the code', 400, undefined],
      ['stand with the code after a jump', 1, 'go to line: 600'],
      // The first line keeps the age and the picture, which the last commit has too, and loses its title.
      ['stand with the code without their title', 1, 'go to line: 60, 190'],
    ] as const
  ).map(([what, line, press]): Scene => ({
    title: `File blame: the lines that stick to the top ${what}`,
    world: { rows: SURVEY, fileBlameStyle: 'bandsAndCommits' },
    ...{ file: 'src/survey.ts', line, pose: 'file-blame' },
    ...(press && { press }),
    expect: {
      anchor: 'code-place',
      text: 'one place, one height, stuck lines 2',
    },
  })),
  {
    ...HOUSE_FILE,
    title: 'File blame: no place for pictures that the user does not want',
    settings: { 'plumbline.hover.showAuthorPicture': false },
    expect: {
      anchor: 'commit-column',
      text: '3 ^ 6 months ago | Change made half a year ago',
    },
  },
  {
    ...HOUSE_FILE,
    title: 'File blame: the pointer over the commits, beside a blank line',
    press: 'column: 8',
    expect: { anchor: 'hover', text: 'Change made some years ago' },
  },
  {
    title: 'File blame: the commits beside the code of a slow blame',
    world: {
      ...{ rows: USUAL, fileBlameStyle: 'bandsAndCommits' },
      arrives: 'first-row-only',
    },
    pose: 'file-blame',
    expect: { anchor: 'commit-column', text: '7 \n8 \n9 ' },
  },
  {
    title: 'File blame: the commits beside code lenses',
    world: { rows: USUAL, fileBlameStyle: 'bandsAndCommits' },
    pose: 'file-blame',
    expect: { anchor: 'code-lens', text: 'Cho Placeholder' },
  },
  // Markdown wraps unless its own setting says otherwise.
  {
    ...WALLS_FILE,
    title: 'File blame: the commits beside a text that does not wrap',
    settings: { '[markdown]': { 'editor.wordWrap': 'off' } },
    expect: { anchor: 'commit-column', text: 'Not committed yet' },
  },
  {
    ...WALLS_FILE,
    title: 'File blame: the bands alone beside a text that wraps',
    expect: { anchor: 'line-end', text: 'Measure the lean from the bottom' },
  },
  {
    ...WALLS_FILE,
    title: 'File blame: a button for the commits where lines wrap',
    expect: { anchor: 'editor-buttons', text: SHOW_COMMITS },
  },
  {
    ...WALLS_FILE,
    title: 'File blame: the button says why lines that wrap have no commits',
    press: `editor button: ${SHOW_COMMITS}`,
    expect: { anchor: 'message', text: NO_WRAP },
  },
  {
    ...WALLS_FILE,
    title: 'File blame: the commits come once word wrap was turned off',
    // Named here, so that the next scene has it as it was.
    settings: { '[markdown]': { 'editor.wordWrap': 'on' } },
    press: `editor button: ${SHOW_COMMITS}, then ${NO_WRAP}`,
    expect: { anchor: 'commit-column', text: 'Not committed yet' },
  },
  {
    title: 'File blame: beside code lenses and a breakpoint',
    world: { rows: USUAL, fileBlameStyle: 'bands' },
    pose: 'file-blame',
    breakpoint: 11,
    // No debugger is there, and a click in the margin sets a breakpoint all the same.
    settings: { 'debug.allowBreakpointsEverywhere': true },
    expect: { anchor: 'breakpoint', text: 'a breakpoint right of the band' },
  },
  {
    title: 'File blame: tall lines that wrap',
    // The first two commits end at a line that wraps, whose last row could be left without a band.
    world: {
      rows: [
        { of: 'wall', lines: 1 },
        { of: 'lean', lines: 7 },
        { of: 'plumb' },
      ],
      fileBlameStyle: 'bands',
    },
    pose: 'file-blame',
    settings: {
      'editor.lineHeight': 34,
      'editor.wordWrap': 'wordWrapColumn',
      'editor.wordWrapColumn': 40,
    },
    expect: {
      anchor: 'band-rows',
      text: 'no band beside the row',
      isAbsent: true,
    },
  },
  {
    title: 'File blame: on the scroll bar alone, without the margin',
    world: { rows: AGES, fileBlameStyle: 'bands' },
    file: 'src/ages.ts',
    line: 1,
    pose: 'file-blame',
    settings: { 'editor.glyphMargin': false },
    expect: { anchor: 'scroll-bar', text: NEWEST_BAND },
  },
  {
    title: 'File blame: a file of 50,000 lines',
    world: { rows: USUAL, fileBlameStyle: 'bandsAndCommits' },
    file: 'src/large.ts',
    pose: 'file-blame',
    expect: {
      anchor: 'commit-column',
      text: '3 days ago | figure 12 | Measure the lean from',
    },
  },
];
