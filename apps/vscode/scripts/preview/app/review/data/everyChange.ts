import type { MadeUpPull } from '../madeUpPull';
import { SAMPLE } from '../sample';
import { BODIES } from './bodies';

const lines = (...all: readonly string[]) => `${all.join('\n')}\n`;

/** A file of every kind of change, and one that is no text. */
export const EVERY_CHANGE: MadeUpPull = {
  ...{ number: 12, title: 'Measure doors by their hinges' },
  ...{ state: 'closed', branch: 'feature/hinges', body: BODIES.doors },
  commits: [],
  ...{
    author: 'ann-example',
    days: 41,
    base: 'b2'.repeat(20),
    head: 'a7'.repeat(20),
  },
  review: { decision: 'approved', checks: 'passed' },
  files: [
    {
      path: 'README.md',
      before: lines('# plumb', '', 'Tells whether a wall stands true.'),
      after: lines(
        '# plumb',
        '',
        'Tells whether a wall or a door stands true.',
      ),
    },
    {
      path: 'docs/guide.md',
      after: lines(
        '# Measuring a door',
        '',
        'Close the door first. A door that stands open leans by its own weight.',
      ),
    },
    {
      // No text has a byte of zero.
      path: 'docs/pictures/wall.png',
      before: new Uint8Array(18_240),
      after: new Uint8Array(20_112),
    },
    {
      path: 'src/doors/hinge.test.ts',
      before: lines(
        "it('finds the hinges of a closed door', () => {",
        '  expect(hingesOf(CLOSED)).toHaveLength(3);',
        '});',
      ),
      after: lines(
        "it('finds the hinges of a closed door', () => {",
        '  expect(hingesOf(CLOSED)).toHaveLength(3);',
        '});',
        '',
        "it('finds them on the other side of an open one', () => {",
        '  expect(hingesOf(OPEN)).toHaveLength(3);',
        '});',
      ),
    },
    {
      path: 'src/doors/hinge.ts',
      before: lines(
        'export const hingesOf = (door: Door) =>',
        '  door.edges.left.filter(isHinge);',
      ),
      after: lines(
        'export function hingesOf(door: Door): readonly Hinge[] {',
        '  const { left, right } = door.edges;',
        '  const found = left.filter(isHinge);',
        '  return found.length > 0 ? found : right.filter(isHinge);',
        '}',
      ),
    },
    SAMPLE,
    {
      ...{ path: 'src/walls/lean/angle.ts', oldPath: 'src/angle.ts' },
      before: lines(
        'export const degrees = (radians: number) =>',
        '  (radians * 180) / 3.14159;',
      ),
      after: lines(
        'export const degrees = (radians: number) =>',
        '  (radians * 180) / Math.PI;',
      ),
    },
    {
      path: 'src/walls/lean/old.ts',
      before: lines(
        'export const leanByEye = (wall: Wall) =>',
        "  wall.looks === 'straight' ? 0 : 1;",
      ),
    },
    {
      ...{ path: 'tools/measure.sh', newMode: '100755' },
      ...{ before: 'node measure.js "$@"\n', after: 'node measure.js "$@"\n' },
    },
  ],
};
