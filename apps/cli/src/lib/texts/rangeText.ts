import type { LineRange } from '../../types/command';

/** Writes ranges of lines, such as `3, 7-12`. */
export const rangeText = (ranges: readonly LineRange[]): string =>
  ranges
    .map(({ from, to }) => (from === to ? `${from}` : `${from}-${to}`))
    .join(', ');
