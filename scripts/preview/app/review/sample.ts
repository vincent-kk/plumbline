/** A file before and after a pull request, and what is known of its comments. */
export const SAMPLE = {
  path: 'src/lean.ts',
  before: `import { readWall } from './readWall';

/** Gives the lean of a wall. */
export function leanOf(wall: Wall): number {
  // The offset is taken from the top.
  const offset = wall.bottom - wall.top;
  return (Math.atan2(offset, wall.height) * 180) / Math.PI;
}

// TODO: measure doors as well.
// They have hinges, which stand out from the wall
// and are taken for its foot.
export const isDoor = ({ name }: Wall) => name.startsWith('door');

/** Tells whether the wall stands true. */
export function isPlumb(wall: Wall, tolerance = 0.5): boolean {
  return Math.abs(leanOf(wall)) <= tolerance; // degrees
}

/** The names of all walls that lean. */
export const leaning = (walls: readonly Wall[]) =>
  walls.filter((wall) => !isPlumb(wall)).map(({ name }) => name);
`,
  after: `import { readWall } from './readWall';

/**
 * Gives the lean of a wall in degrees.
 * It is positive when the top leans to the right, as in the drawing of the manual.
 */
export function leanOf(wall: Wall): number {
  // The top is taken against the bottom, so that a lean to the right is positive.
  const offset = wall.top - wall.bottom;
  return (Math.atan2(offset, wall.height) * 180) / Math.PI;
}

export const isDoor = ({ name }: Wall) => name.startsWith('door');

// eslint-disable-next-line no-warning-comments
/** Tells whether the wall stands true, within a tolerance in degrees. */
export function isPlumb(wall: Wall, tolerance = 0.2): boolean {
  return Math.abs(leanOf(wall)) <= tolerance; // in degrees
}

/** The names of all walls that lean, in the order of the plan. */
export const leaning = (walls: readonly Wall[]) =>
  walls.filter((wall) => !isPlumb(wall)).map(({ name }) => name);
`,
  // The changed offset, the directive and the tolerance are code, and so are the comments beside them.
  verdict: {
    kind: 'judged',
    isCommentsOnly: false,
    changes: [
      { base: { start: 2, end: 3 }, head: { start: 2, end: 6 } },
      { base: { start: 9, end: 12 }, head: { start: 12, end: 12 } },
      { base: { start: 19, end: 20 }, head: { start: 20, end: 21 } },
    ],
  },
} as const;
