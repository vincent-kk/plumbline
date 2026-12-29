import type { LineRange } from '../../types/command';

/** Makes one range of those that follow each other without a gap. They are given in the order of their lines. */
export function joinRanges(ranges: readonly LineRange[]): readonly LineRange[] {
  const joined: LineRange[] = [];
  for (const { from, to } of ranges) {
    const last = joined.at(-1);
    if (last !== undefined && last.to + 1 === from) {
      joined[joined.length - 1] = { from: last.from, to };
    } else {
      joined.push({ from, to });
    }
  }
  return joined;
}
