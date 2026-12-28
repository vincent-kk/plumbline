import { BODIES } from './data/bodies';
import { DEEP_FILES } from './data/deepFiles';
import { DOORS } from './data/doors';
import { EVERY_CHANGE } from './data/everyChange';
import { file } from './data/file';
import { fullId, spanOf } from './data/ids';
import { manyFiles } from './data/manyFiles';
import type { MadeUpPull } from './madeUpPull';

/** The login that asks. */
export const USER = 'me-example';

const LARGE = manyFiles(214);

/** Enough that were merged to make the list scroll. */
const OLD = [
  ...['Measure a wall from a photo', 'Tell a door from a wall'],
  ...['Name the wall in every message', 'Read the drawing of a floor'],
  ...['Give the height of a step', 'Ask before a drawing is left'],
  ...['Keep the last ten measures', 'Print a report for each floor'],
  ...['Find a wall that leans', 'Read a level with two bubbles'],
  ...['Say which wall is the outer one', 'Count the steps of a stair'],
  ...['Measure in feet as well', 'Begin with one wall'],
];
const AUTHORS = ['ann-example', 'bo-sample', 'cho-placeholder'];

const LEVEL: MadeUpPull = {
  ...{ ...spanOf(3), number: 3, title: 'Try a level for floors' },
  ...{ author: 'ann-example', days: 12, state: 'open', branch: 'level' },
  ...{ body: BODIES.tools, commits: [] },
  review: { decision: 'review-required', checks: 'passed' },
  files: [
    file(
      'src/floors/level.ts',
      [],
      ['export const isLevel = (floor: Floor) => floor.lean === 0;'],
    ),
  ],
};

/** The pull requests of each repository by its owner, the newest first. */
export const PULLS: Readonly<
  Record<'house' | 'ann-example', readonly MadeUpPull[]>
> = {
  house: [
    DOORS,
    {
      ...spanOf(58),
      ...{
        number: 58,
        title: 'Move every measure into a folder of its own, with its tests',
      },
      ...{ author: 'cho-placeholder', days: 3, state: 'open' },
      ...{ isRequested: true, branch: 'refactor/folders-for-every-measure' },
      ...{
        review: { decision: 'changes-requested', checks: 'pending' },
      },
      ...{ body: BODIES.folders, files: LARGE },
      commits: Array.from({ length: 6 }, (_, at) => ({
        ...{ id: fullId(`c${at}4e1d${at}`), title: `Move part ${6 - at} of 6` },
        ...{ author: 'cho-placeholder', days: at + 3 },
        files: LARGE.slice(at * 36, (at + 1) * 36),
      })),
    },
    {
      ...spanOf(47),
      ...{ number: 47, title: 'Read the drawing of a whole floor' },
      ...{ author: 'cho-placeholder', days: 3, state: 'open' },
      ...{ branch: 'feature/drawings' },
      ...{ review: { decision: 'review-required', checks: 'passed' } },
      ...{ body: BODIES.tools, files: DEEP_FILES },
      commits: [
        {
          ...{
            id: fullId('b41d7e9'),
            title: 'Show the drawing before it is read',
          },
          ...{ author: 'cho-placeholder', days: 3 },
          files: DEEP_FILES.slice(4, 8),
        },
        {
          ...{ id: fullId('60c9a2f'), title: 'Read walls and stairs' },
          ...{ author: 'cho-placeholder', days: 4 },
          files: DEEP_FILES.slice(0, 4),
        },
      ],
    },
    {
      ...spanOf(39),
      ...{ number: 39, title: 'Read a laser, also through a window' },
      ...{ author: 'bo-sample', days: 4, state: 'open' },
      ...{ branch: '2.0.0/new-doors' },
      ...{ review: { decision: 'changes-requested', checks: 'pending' } },
      body: BODIES.laser,
      files: [
        file(
          'src/laser/readLaser.ts',
          [],
          [
            'const GLASS_M = 0.004;',
            '',
            'export const readLaser = ({ metres, panes }: Beam) =>',
            '  metres - panes * GLASS_M;',
          ],
        ),
      ],
      commits: [],
    },
    {
      ...spanOf(36),
      ...{ number: 36, title: 'Update the tools', author: USER },
      ...{ days: 6, state: 'open', isMine: true },
      ...{ branch: 'chore/tools' },
      ...{
        review: { decision: 'approved', checks: 'failed' },
        body: BODIES.tools,
      },
      files: [
        file(
          'package.json',
          ['{', '  "version": "0.2.0"', '}'],
          ['{', '  "version": "0.3.0"', '}'],
        ),
      ],
      commits: [],
    },
    {
      ...spanOf(33),
      ...{ number: 33, title: 'Read the measures of a laser' },
      ...{ author: 'bo-sample', days: 9, state: 'merged' },
      ...{ branch: 'feature/beam' },
      ...{
        review: { decision: 'approved', checks: 'passed' },
        body: BODIES.laser,
      },
      ...{
        files: [
          file(
            'src/laser/Beam.ts',
            [],
            ['export interface Beam {', '  readonly metres: number;', '}'],
          ),
        ],
        commits: [],
      },
    },
    {
      ...spanOf(13),
      ...{ number: 13, title: 'Good work, please read', author: 'stranger' },
      ...{ days: 40, state: 'closed', branch: 'patch-1' },
      ...{ review: { decision: 'review-required', checks: 'failed' } },
      ...{
        body: BODIES.hostile,
        files: [
          file(
            'README.md',
            ['# plumb'],
            ['# plumb', '', 'Now with a better manual.'],
          ),
        ],
        commits: [],
      },
    },
    EVERY_CHANGE,
    ...OLD.map((title, at): MadeUpPull => {
      const files = LARGE.slice(at * 9, (at + 1) * 9);
      const by = { author: AUTHORS[at % 3] ?? '', days: at + 10 };
      return {
        ...{ ...spanOf(32 - at), ...by, number: 32 - at, title, files },
        ...{ state: 'merged', branch: `feature/${32 - at}` },
        review: { decision: 'approved', checks: 'passed' },
        body: BODIES.folders,
        commits: [{ ...by, id: fullId(`d${at + 10}7c0a`), title, files }],
      };
    }),
  ],
  'ann-example': [LEVEL],
};

/** As many files as GitHub tells of at most. It is in no list unless a scene asks for it. */
export const LARGEST: MadeUpPull = {
  ...{ ...spanOf(60), number: 60, title: 'Give every house its measures' },
  ...{ author: 'cho-placeholder', days: 1, state: 'open', isRequested: true },
  ...{ branch: 'feature/houses', body: BODIES.tools, commits: [] },
  review: { decision: 'review-required', checks: 'pending' },
  files: manyFiles(3000),
};
