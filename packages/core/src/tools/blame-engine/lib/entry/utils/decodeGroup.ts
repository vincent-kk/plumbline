import type { BlameGroup } from '#core/tools/blame-engine/types/fileBlame';
import { ENTRY_LAYOUT } from '../entryLayout';

const { flags: FLAGS, noPrevious, maxFlags } = ENTRY_LAYOUT;

/**
 * Decodes the group at `at` of an entry and checks its own fields: the commit and
 * previous commit indexes, both path indexes, a line count and original line of at
 * least 1, and flags of at most `maxFlags`. Line continuity is the caller's check.
 * @param commits - The entry's commit table, as hexadecimal ids.
 * @param paths - The entry's path table; a path index is one more than its place.
 * @returns The group, or `undefined` when a field is out of range.
 */
export function decodeGroup(
  bytes: Buffer,
  at: number,
  commits: readonly string[],
  paths: readonly Uint8Array[],
): BlameGroup | undefined {
  const field = (n: number) => bytes.readUInt32LE(at + 4 * n);
  const commit = commits[field(0)];
  const [path, flags, before, beforePath] = [
    field(4),
    field(5),
    field(6),
    field(7),
  ];
  const previous = before === noPrevious ? undefined : commits[before];
  const valid =
    commit !== undefined &&
    field(1) > 0 &&
    field(3) > 0 &&
    path <= paths.length &&
    flags <= maxFlags &&
    (previous !== undefined || (before === noPrevious && beforePath === 0)) &&
    beforePath <= paths.length;
  return valid
    ? {
        commit,
        origLine: field(1),
        finalLine: field(2),
        count: field(3),
        ...(path === 0 ? {} : { origPath: paths[path - 1] }),
        ...(flags & FLAGS.boundary ? { boundary: true as const } : {}),
        ...(previous === undefined ? {} : { previousCommit: previous }),
        ...(beforePath === 0 ? {} : { previousPath: paths[beforePath - 1] }),
        ...(flags & FLAGS.ignored ? { ignored: true as const } : {}),
        ...(flags & FLAGS.unblamable ? { unblamable: true as const } : {}),
      }
    : undefined;
}
