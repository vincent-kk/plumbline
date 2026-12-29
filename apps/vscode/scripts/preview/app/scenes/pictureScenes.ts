import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import { GRADE_TRACES } from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';
import { picturedRepository } from '../graph/data/picturedRepository';
import { contentAt } from '../review/answers/contentAt';
import { CAST, type CastCommit } from '../world/cast';
import { SAMPLE_PICTURE } from '../world/pictures';
import type { Row, World } from '../world/world';
import type { Scene } from './scene';

const { confirmed, none } = GRADE_TRACES;

/** What GitHub knows of the pull request that a commit names in its title. */
const pullOf = ({ authorTime, summary }: CastCommit, title: string) => {
  const number = Number(/#(\d+)/.exec(summary)?.[1]);
  const url = `${confirmed.repositoryUrl}/pull/${number}`;
  const pull = { number, url, title, state: 'merged', at: authorTime } as const;
  return { ...confirmed, number, url, pulls: [pull] } satisfies PullTrace;
};
/** That of the newest commit, which is still open. */
const LOW_WALLS = pullOf(CAST.low, 'Skip low walls');
/** Those of the commits of both files. The oldest came in by none. */
const PULLS: World['pullOf'] = {
  walls: none,
  houses: none,
  low: {
    ...LOW_WALLS,
    grade: 'open',
    pulls: LOW_WALLS.pulls.map((one) => ({ ...one, state: 'open' as const })),
  },
  upright: pullOf(CAST.upright, 'Tell whether a wall stands true'),
  measured: pullOf(CAST.measured, 'Measure walls from the bottom up'),
  roof: pullOf(CAST.roof, 'Let a house carry a roof'),
  mend: pullOf(CAST.mend, 'List the walls to mend'),
  worst: pullOf(CAST.worst, 'Give the worst lean of a house'),
  heavy: pullOf(CAST.heavy, 'Ask more of a wall under a heavy roof'),
};

const [BO, CHO] = [
  'https://avatars.githubusercontent.com/u/2',
  'https://avatars.githubusercontent.com/u/3',
];
/** The picture of the author of each commit. */
const PICTURES = {
  ...{ low: SAMPLE_PICTURE, measured: SAMPLE_PICTURE, mend: SAMPLE_PICTURE },
  ...{ houses: BO, walls: BO, worst: BO },
  ...{ heavy: CHO, roof: CHO, upright: CHO },
};

/** The blame of `src/plumb.ts`, whose lean was measured anew three days ago. */
const PLUMB: readonly Row[] = [
  { of: 'walls', lines: 7 },
  { of: 'measured', lines: 6 },
  { of: 'upright' },
];

/** The blame of `src/house.ts`, whose lines came in over years. */
const HOUSE: readonly Row[] = [
  { of: 'houses', lines: 5 },
  { of: 'roof', lines: 1 },
  { of: 'houses', lines: 2 },
  { of: 'roof', lines: 2 },
  { of: 'mend', lines: 2 },
  { of: 'heavy', lines: 1 },
  { of: 'low', lines: 6 },
  { of: 'mend', lines: 1 },
  { of: 'worst' },
];

/**
 * More room for what is shown, by settings that anybody can choose. The status bar goes too, since most of it tells of
 * the browser that VS Code runs in here.
 */
const ROOM = {
  'comments.openView': 'never',
  'editor.fontSize': 14,
  'editor.hideCursorInOverviewRuler': true,
  'editor.overviewRulerBorder': false,
  // A file that fits into the window begins at its first line then, wherever the cursor is.
  'editor.scrollBeyondLastLine': false,
  'editor.scrollbar.horizontal': 'hidden',
  'editor.scrollbar.vertical': 'hidden',
  'editor.stickyScroll.enabled': false,
  'window.commandCenter': false,
  'window.menuBarVisibility': 'hidden',
  'workbench.activityBar.location': 'hidden',
  'workbench.layoutControl.enabled': false,
  'workbench.statusBar.visible': false,
};

/** The file whose lines are colored by their age. */
const GROWN = { file: 'src/house.ts', line: 18, settings: ROOM } as const;

/** What `scripts/pictures` takes the pictures of the page in the marketplace from. */
export const PICTURE_SCENES: readonly Scene[] = [
  {
    ...GROWN,
    title: 'Picture: a line, its commit and its history',
    world: {
      ...{ rows: HOUSE, fileBlameStyle: 'bands' },
      ...{ picturesOf: PICTURES, pullOf: PULLS },
    },
    pose: 'file-blame',
    thenPose: 'side-bar',
    expect: { anchor: 'code-lens', text: 'PR #42' },
  },
  {
    title: 'Picture: a line and its hover',
    world: { rows: PLUMB, picturesOf: PICTURES, pullOf: PULLS },
    settings: ROOM,
    expect: { anchor: 'code-lens', text: 'PR #34' },
  },
  {
    ...GROWN,
    title: 'Picture: a file that grew over years',
    world: {
      ...{ rows: HOUSE, fileBlameStyle: 'bandsAndCommits' },
      ...{ picturesOf: PICTURES, pullOf: PULLS },
    },
    pose: 'file-blame',
    expect: { anchor: 'commit-column', text: '2 years ago' },
  },
  {
    title: 'Picture: branches at work',
    world: { rows: [] },
    graph: { repository: picturedRepository },
    settings: ROOM,
    expect: { anchor: 'graph', text: CAST.measured.summary },
  },
  {
    title: 'Picture: a pull request is reviewed',
    world: { rows: PLUMB, contentAt, pullOf: PULLS },
    review: {
      ...{ pull: 41, isPictured: true },
      opened: { path: 'src/doors/hinge.ts' },
      commented: {
        ...{ path: 'src/doors/hinge.ts', line: 8 },
        body: 'Can a door have hinges on both sides? Then the right ones would never be measured.',
      },
    },
    settings: ROOM,
    expect: { anchor: 'review', text: '2 / 10 viewed' },
  },
];
