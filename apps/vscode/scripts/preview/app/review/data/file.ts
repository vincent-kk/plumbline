import type { MadeUpFile } from '../madeUpPull';

const textOf = (lines: readonly string[]) =>
  lines.map((line) => `${line}\n`).join('');

/** Makes a file from the lines of its two texts; one without any before was added, and one without any after was deleted. */
export const file = (
  path: string,
  before: readonly string[],
  after: readonly string[],
  viewed?: MadeUpFile['viewed'],
): MadeUpFile => ({
  path,
  ...(before.length > 0 && { before: textOf(before) }),
  ...(after.length > 0 && { after: textOf(after) }),
  ...(viewed && { viewed }),
});
