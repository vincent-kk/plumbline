/**
 * Refuses what is no line, counted from 1.
 * @throws TypeError when `line` is not a whole number above 0.
 */
export function assertLineNumber(line: number): void {
  if (!Number.isSafeInteger(line) || line < 1) {
    throw new TypeError('not a line number');
  }
}
