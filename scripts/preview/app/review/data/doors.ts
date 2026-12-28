import type { MadeUpPull } from '../madeUpPull';
import { BODIES } from './bodies';
import { file } from './file';
import { fullId, spanOf } from './ids';

/** The first line alone changed among the comments. */
const firstComment = (isCommentsOnly: boolean) => ({
  ...{ kind: 'judged' as const, isCommentsOnly },
  changes: [{ base: { start: 0, end: 1 }, head: { start: 0, end: 1 } }],
});

const HINGE = 'src/doors/hinge.ts';
const FIRST = [
  'export const hingesOf = (door: Door) =>',
  '  door.edges.left.filter(isHinge);',
];
const HALF = [
  'export function hingesOf(door: Door): readonly Hinge[] {',
  '  return door.edges.left.filter(isHinge);',
  '}',
];
const LAST = [
  'export function hingesOf(door: Door): readonly Hinge[] {',
  '  const { left, right } = door.edges;',
  '  const found = left.filter(isHinge);',
  '  // An open door shows its hinges on the other side.',
  '  return found.length > 0 ? found : right.filter(isHinge);',
  '}',
];
const TEST = [
  "it('finds the hinges of a closed door', () => {",
  '  expect(hingesOf(CLOSED)).toHaveLength(3);',
  '});',
];
const OPEN_TEST = [
  ...TEST,
  '',
  "it('finds them on the other side of an open one', () => {",
  '  expect(hingesOf(OPEN)).toHaveLength(3);',
  '});',
];
const LEAN = [
  '/** Gives the lean of a wall. */',
  'export function leanOf(wall: Wall): number {',
  '  const offset = wall.bottom - wall.top;',
  '  return (Math.atan2(offset, wall.height) * 180) / Math.PI;',
  '}',
];
const LEAN_NOW = [
  '/** Gives the lean of a wall in degrees, positive to the right. */',
  'export function leanOf(wall: Wall): number {',
  '  const offset = wall.top - wall.bottom;',
  '  return (Math.atan2(offset, wall.height) * 180) / Math.PI;',
  '}',
];
const angle = (pi: string) => [
  'export const degrees = (radians: number) =>',
  `  (radians * 180) / ${pi};`,
];
const guide = file(
  'docs/guide.md',
  [],
  [
    '# Measuring a door',
    '',
    'Close the door first. A door that stands open leans by its own weight.',
  ],
);
const readme = file(
  'README.md',
  ['# plumb', '', 'Tells whether a wall stands true.'],
  ['# plumb', '', 'Tells whether a wall or a door stands true.'],
  'viewed',
);
const angles = file(
  'src/walls/lean/angle.ts',
  angle('3.14159'),
  angle('Math.PI'),
  'viewed',
);
const lean = {
  ...file('src/walls/lean/lean.ts', LEAN, LEAN_NOW, 'dismissed'),
  verdict: firstComment(false),
};
const byEye = file(
  'src/walls/lean/byEye.ts',
  [
    'export const leanByEye = (wall: Wall) =>',
    "  wall.looks === 'straight' ? 0 : 1;",
  ],
  [],
);

const readWall = {
  ...file(
    'src/walls/readWall.ts',
    [
      '// Reads the wall.',
      'export const readWall = (tape: Tape) => tape.wall;',
    ],
    [
      '// Reads the wall from a tape. The foot comes first.',
      'export const readWall = (tape: Tape) => tape.wall;',
    ],
  ),
  verdict: firstComment(true),
};
const leanTest = file(
  'src/walls/lean/lean.test.ts',
  ["it('leans to the left', () => {", '  expect(leanOf(LEFT)).toBe(2);', '});'],
  [
    "it('leans to the left', () => {",
    '  expect(leanOf(LEFT)).toBe(-2);',
    '});',
  ],
);
const door = file(
  'src/doors/Door.ts',
  [],
  [
    'export interface Door extends Wall {',
    '  readonly edges: Readonly<Record<Side, readonly Part[]>>;',
    '}',
  ],
);

/** A usual pull request: a few files of every state, in four commits. */
export const DOORS: MadeUpPull = {
  ...spanOf(41),
  ...{ number: 41, title: 'Measure doors as well as walls' },
  ...{ author: 'ann-example', days: 1, state: 'open', isRequested: true },
  ...{ branch: 'feature/doors' },
  ...{ review: { decision: 'review-required', checks: 'passed' } },
  body: BODIES.doors,
  files: [
    ...[guide, readme],
    file('src/doors/hinge.test.ts', TEST, OPEN_TEST),
    file(HINGE, FIRST, LAST),
    ...[door, angles, byEye, leanTest, lean, readWall],
  ],
  commits: [
    {
      ...{ id: fullId('a7c41e0'), title: 'Find the hinges of an open door' },
      ...{ author: 'ann-example', days: 1 },
      files: [
        file('src/doors/hinge.test.ts', TEST, OPEN_TEST),
        file(HINGE, HALF, LAST),
        door,
      ],
    },
    {
      ...{ id: fullId('5d1b9f2'), title: 'Give every lean in degrees' },
      ...{ author: 'ann-example', days: 2 },
      files: [angles, byEye, leanTest, lean, readWall],
    },
    {
      ...{
        id: fullId('9e03a6c'),
        title: 'Tell in the manual how a door is measured',
      },
      ...{ author: 'bo-sample', days: 2 },
      files: [guide, readme],
    },
    {
      ...{
        id: fullId('1f88d47'),
        title: 'Write the search for hinges as a function',
      },
      ...{ author: 'ann-example', days: 3 },
      files: [file(HINGE, FIRST, HALF)],
    },
  ],
  threads: [
    {
      ...{ path: HINGE, line: 2, side: 'base', isResolved: false },
      ...{ isOutdated: false, commentCount: 1 },
      comments: [
        {
          author: 'bo-sample',
          body: 'Is the left side always the one with the hinges?',
          createdAt: 1_797_000_000,
        },
      ],
    },
  ],
};
