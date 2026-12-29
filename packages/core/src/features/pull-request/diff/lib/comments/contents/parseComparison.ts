import type { Change } from '#core/features/pull-request/diff/types/commentVerdict';

/** So many lines around a change that each file is there as a whole. */
export const ALL_LINES = '--unified=1000000000';

const HUNK = '@@ ';
const REMOVED = '-';
const ADDED = '+';
/** Says that the line before has no end. */
const NO_END = '\\';

/** Both texts of a diff that has every line, and its changes. */
export interface ParsedComparison {
  readonly base: string;
  readonly head: string;
  readonly changes: readonly Change[];
}

/**
 * Reads both sides out of one diff, so that the numbers of its lines cannot be those of other texts.
 * @param diff - What git prints of two contents with all lines around the changes.
 * @returns Nothing for a diff without lines, as of a file that git takes for a binary one.
 */
export function parseComparison(diff: string): ParsedComparison | undefined {
  const lines = diff.split('\n');
  const first = lines.findIndex((line) => line.startsWith(HUNK));
  if (first < 0) {
    return undefined;
  }
  const sides = { base: [] as string[], head: [] as string[] };
  const changes: Change[] = [];
  let from: { base: number; head: number } | undefined;
  const sizes = () => ({ base: sides.base.length, head: sides.head.length });
  const endChange = () => {
    if (from !== undefined) {
      const to = sizes();
      changes.push({
        base: { start: from.base, end: to.base },
        head: { start: from.head, end: to.head },
      });
      from = undefined;
    }
  };
  let last: (keyof typeof sides)[] = [];
  // The last line of the output ends too.
  for (const line of lines.slice(first + 1, -1)) {
    const mark = line.charAt(0);
    if (mark === NO_END) {
      last.forEach((side) => {
        sides[side].push(sides[side].pop()?.slice(0, -1) ?? '');
      });
      continue;
    }
    last =
      mark === REMOVED
        ? ['base']
        : mark === ADDED
          ? ['head']
          : ['base', 'head'];
    if (last.length === 1) {
      from ??= sizes();
    } else {
      endChange();
    }
    last.forEach((side) => sides[side].push(`${line.slice(1)}\n`));
  }
  endChange();
  return { base: sides.base.join(''), head: sides.head.join(''), changes };
}
