import type { Row } from '../world/world';

/** The usual blame of `src/plumb.ts`: three authors, the cursor's line changed three days ago. */
export const USUAL: readonly Row[] = [
  { of: 'wall', lines: 7 },
  { of: 'lean', lines: 6 },
  { of: 'plumb' },
];

/** The same file with the function of the cursor given to another row. */
export const withLean = (row: Omit<Row, 'lines'>): readonly Row[] => [
  { of: 'wall', lines: 7 },
  { ...row, lines: 6 },
  { of: 'plumb' },
];
