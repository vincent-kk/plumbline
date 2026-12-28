import { CAST } from '../../world/cast';
import type { MadeUpPull } from '../madeUpPull';
import { DOORS } from './doors';
import { file } from './file';

const HINGE = file(
  'src/doors/hinge.ts',
  [
    "import { isHinge } from '../parts/isHinge';",
    '',
    '/** Gives the hinges of a door. */',
    'export const hingesOf = (door: Door) =>',
    '  door.edges.left.filter(isHinge);',
    '',
    '/** Tells on which side a door hangs. */',
    "export const sideOf = (door: Door): Side => 'left';",
  ],
  [
    "import { isHinge } from '../parts/isHinge';",
    '',
    '/** Gives the hinges of a door, from the top down. */',
    'export function hingesOf(door: Door): readonly Hinge[] {',
    '  const { left, right } = door.edges;',
    '  const found = left.filter(isHinge);',
    '  // An open door shows its hinges on the other side.',
    '  return found.length > 0 ? found : right.filter(isHinge);',
    '}',
    '',
    '/** Tells on which side a door hangs. */',
    'export const sideOf = (door: Door): Side =>',
    "  door.edges.left.some(isHinge) ? 'left' : 'right';",
    '',
    '/** Gives the line through the hinges. */',
    'export function axisOf(door: Door): Line {',
    '  const [top, ...others] = hingesOf(door);',
    '  const bottom = others.at(-1) ?? top;',
    '  return { from: bottom.foot, to: top.foot };',
    '}',
  ],
);

/**
 * The usual pull request with a comparison that fills an editor, between the commits that the graph of the pictures
 * shows. The head ends in other digits than the commit, whose files are fewer.
 */
export const PICTURED_DOORS: MadeUpPull = {
  ...DOORS,
  base: CAST.measured.commit,
  head: (DOORS.commits[0]?.id ?? '').replaceAll('0', '3').replace('e3', 'e0'),
  files: DOORS.files.map((one) => (one.path === HINGE.path ? HINGE : one)),
  threads: DOORS.threads?.map((one) => ({ ...one, line: 5 })) ?? [],
};
