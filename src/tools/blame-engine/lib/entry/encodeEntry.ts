import { ENTRY_FORMAT_VERSION } from '../../constants/blameFormat';
import type { FileBlame } from '../../types/fileBlame';
import { isUncommitted } from '../isUncommitted';
import { ENTRY_LAYOUT } from './entryLayout';

/**
 * Encodes a line-to-commit table as a shared entry in the layout of
 * card `bl-7`; the module's `DETAIL.md` records the choices it leaves open. Only commit
 * ids, line numbers and paths go in.
 * @param idBytes - Bytes per commit id in the repository, 20 or 32; an empty file's
 *   table has no id to tell it.
 * @returns The entry bytes, or `undefined` when a line is not committed or an id has
 *   another length; such a table is never shared.
 */
export function encodeEntry(
  blame: FileBlame,
  idBytes: number,
): Uint8Array | undefined {
  const commits = new Map<string, number>();
  const paths = new Map<string, number>();
  const indexOf = (table: Map<string, number>, key: string) => {
    const known = table.get(key);
    return known ?? table.set(key, table.size).size - 1;
  };
  const pathIndex = (path: Uint8Array | undefined) =>
    path === undefined
      ? 0
      : indexOf(paths, Buffer.from(path).toString('hex')) + 1;
  const { flags } = ENTRY_LAYOUT;
  const rows = blame.groups.map((group) => [
    indexOf(commits, group.commit),
    group.origLine,
    group.finalLine,
    group.count,
    pathIndex(group.origPath),
    (group.boundary ? flags.boundary : 0) |
      (group.ignored ? flags.ignored : 0) |
      (group.unblamable ? flags.unblamable : 0),
    group.previousCommit === undefined
      ? ENTRY_LAYOUT.noPrevious
      : indexOf(commits, group.previousCommit),
    group.previousCommit === undefined ? 0 : pathIndex(group.previousPath),
  ]);
  const ids = [...commits.keys()];
  const width = idBytes;
  if (ids.some((c) => c.length / 2 !== width || isUncommitted(c))) {
    return undefined;
  }
  const header = Buffer.alloc(ENTRY_LAYOUT.headerBytes);
  ENTRY_LAYOUT.magic.copy(header, 0);
  header.writeUInt16LE(ENTRY_FORMAT_VERSION, 4);
  header.writeUInt8(width, 6);
  [blame.lineCount, rows.length, commits.size, paths.size].forEach((n, i) =>
    header.writeUInt32LE(n, 8 + 4 * i),
  );
  const groups = Buffer.alloc(rows.length * ENTRY_LAYOUT.groupBytes);
  rows.flat().forEach((n, i) => groups.writeUInt32LE(n, 4 * i));
  const pathBytes = [...paths.keys()].flatMap((hex) => {
    const bytes = Buffer.from(hex, 'hex');
    const length = Buffer.alloc(4);
    length.writeUInt32LE(bytes.length);
    return [length, bytes];
  });
  return Uint8Array.from(
    Buffer.concat([
      header,
      groups,
      ...ids.map((c) => Buffer.from(c, 'hex')),
      ...pathBytes,
    ]),
  );
}
