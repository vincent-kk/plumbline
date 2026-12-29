import { firstFrom } from './firstFrom';

/** Where a line of a file stands in a document that lacks some of them, all counted from 0. */
interface ShownLine {
  readonly at: number;
  /** The document lacks it, and this is the next line that it has, or its last one. */
  readonly isLeftOut: boolean;
}

/**
 * Finds the place of a line of a file.
 * @param lines - For each line of the document the one in the file, in their order; missing for a document that has them all.
 */
export function shownLine(
  lines: readonly number[] | undefined,
  line: number,
): ShownLine {
  if (lines === undefined) {
    return { at: line, isLeftOut: false };
  }
  const next = firstFrom(lines, line);
  return {
    at: Math.max(0, Math.min(next, lines.length - 1)),
    isLeftOut: lines[next] !== line,
  };
}
