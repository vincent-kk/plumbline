import { LINE_COLOR_COUNT } from '../../constants/sizes';

/** The colors of the lines, chosen row by row. */
export interface LineColors {
  /** Goes on to the next row. */
  add(lane: number, line: number): void;
  of(line: number): number;
}

/**
 * Creates the choice of a color for each line. A line gets it at its first row, unlike those of the
 * line before it in its lane and of the lines at both sides, and keeps it.
 */
export function createLineColors(): LineColors {
  const colors = new Map<number, number>();
  /** The color of the last line in each lane. */
  const last: number[] = [];
  let next = 0;
  return {
    add: (lane, line) => {
      const known = colors.get(line);
      if (known !== undefined) {
        last[lane] = known;
        return;
      }
      const beside = [last[lane - 1], last[lane], last[lane + 1]];
      while (beside.includes(next)) {
        next = (next + 1) % LINE_COLOR_COUNT;
      }
      colors.set(line, next);
      last[lane] = next;
      next = (next + 1) % LINE_COLOR_COUNT;
    },
    // A line that has no commit yet is one that leads to a row further down.
    of: (line) => colors.get(line) ?? line % LINE_COLOR_COUNT,
  };
}
