/** `(#N)` at the end, as GitHub writes it on a squash; at most nine digits. */
const TITLE_NUMBER = /\(#([1-9]\d{0,8})\)\s*$/;

/**
 * Reads the pull request number at the end of a commit title.
 * @returns The number, or `undefined` when the title does not end in `(#N)`.
 */
export function readTitleNumber(title: string): number | undefined {
  const digits = TITLE_NUMBER.exec(title)?.[1];
  return digits === undefined ? undefined : Number(digits);
}
