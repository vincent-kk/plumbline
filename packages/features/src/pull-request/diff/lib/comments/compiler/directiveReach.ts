/** Coverage tools count the lines after such a comment, comments and empty ones among them. */
const COUNTED = /\b(?:c8|v8|node:coverage)\s+ignore\s+next\s+(\d+)/;

/** Tells how many lines after a comment it speaks of by their number; none for most. */
export const directiveReach = (comment: string): number =>
  Number(COUNTED.exec(comment)?.[1] ?? 0);
