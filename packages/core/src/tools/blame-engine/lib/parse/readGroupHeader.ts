import type { Sha } from '#core/tools/git';

/** The first line of a group: `<sha> <original line> <final line> <line count>`. */
export interface GroupHeader {
  readonly commit: Sha;
  readonly origLine: number;
  readonly finalLine: number;
  readonly count: number;
}

const GROUP_HEADER =
  /^([0-9a-f]{40}|[0-9a-f]{64}) ([1-9][0-9]*) ([1-9][0-9]*) ([1-9][0-9]*)$/;

/**
 * Reads a group's first line; a 40-digit id is SHA-1, a 64-digit id SHA-256.
 * @returns The header, or `undefined` when the line has another shape or a count of 0.
 */
export function readGroupHeader(
  line: Uint8Array | undefined,
): GroupHeader | undefined {
  const match =
    line === undefined
      ? null
      : GROUP_HEADER.exec(Buffer.from(line).toString('latin1'));
  if (match === null) {
    return undefined;
  }
  const [, commit = '', origLine = '', finalLine = '', count = ''] = match;
  return {
    commit,
    origLine: Number(origLine),
    finalLine: Number(finalLine),
    count: Number(count),
  };
}
