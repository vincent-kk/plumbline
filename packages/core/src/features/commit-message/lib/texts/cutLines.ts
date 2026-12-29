import type { PatchLines } from '../../types/change';

const HUNK = '@@ ';

/**
 * Cuts the lines of a file to a number of characters: between two of its changes, or within the first one when that alone is
 * too long.
 * @returns The lines that stay, with how many are left out.
 */
export function cutLines(
  { lines, more }: PatchLines,
  characters: number,
): PatchLines {
  let size = 0;
  let fitting = 0;
  while (
    fitting < lines.length &&
    (size += (lines[fitting]?.length ?? 0) + 1) <= characters
  ) {
    fitting += 1;
  }
  if (fitting === lines.length) {
    return { lines, more };
  }
  const between = lines.findLastIndex(
    (line, at) => at <= fitting && at > 0 && line.startsWith(HUNK),
  );
  const end = between === -1 ? fitting : between;
  return { lines: lines.slice(0, end), more: more + lines.length - end };
}
