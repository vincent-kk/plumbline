import { ENTRY_FORMAT_VERSION } from '../../constants/blameFormat';
import type { BlameGroup, FileBlame } from '../../types/fileBlame';
import { isUncommitted } from '../isUncommitted';
import { ENTRY_LAYOUT } from './entryLayout';
import { decodeGroup } from './utils/decodeGroup';

/** Reads the path table at `offset`; `undefined` when it does not end exactly at the end. */
const readPaths = (bytes: Buffer, offset: number, count: number) => {
  const paths: Uint8Array[] = [];
  for (let i = 0; i < count && offset + 4 <= bytes.length; i++) {
    const length = bytes.readUInt32LE(offset);
    paths.push(
      Uint8Array.from(bytes.subarray(offset + 4, offset + 4 + length)),
    );
    offset += 4 + length;
  }
  return paths.length === count && offset === bytes.length ? paths : undefined;
};

/**
 * Decodes a shared entry and checks it whole: magic, version, id width, table sizes,
 * indexes, flags, previous commits, no uncommitted id, and final lines that cover 1 to
 * N once in order (card `cs-6` treats any failure as a miss).
 * @returns The table, or `undefined` when any check fails.
 */
export function decodeEntry(entry: Uint8Array): FileBlame | undefined {
  const bytes = Buffer.from(entry);
  const { headerBytes, groupBytes } = ENTRY_LAYOUT;
  if (
    bytes.length < headerBytes ||
    !bytes.subarray(0, 4).equals(ENTRY_LAYOUT.magic)
  ) {
    return undefined;
  }
  const u32 = (offset: number) => bytes.readUInt32LE(offset);
  const width = bytes.readUInt8(6);
  const lineCount = u32(8);
  const groupCount = u32(12);
  const commitCount = u32(16);
  const pathCount = u32(20);
  const commitsAt = headerBytes + groupCount * groupBytes;
  const pathsAt = commitsAt + commitCount * width;
  const valid =
    bytes.readUInt16LE(4) === ENTRY_FORMAT_VERSION &&
    ENTRY_LAYOUT.widths.has(width) &&
    bytes[7] === 0;
  const paths =
    valid && pathsAt <= bytes.length
      ? readPaths(bytes, pathsAt, pathCount)
      : undefined;
  if (paths === undefined) {
    return undefined;
  }
  const commits = Array.from({ length: commitCount }, (_, i) =>
    bytes
      .subarray(commitsAt + i * width, commitsAt + (i + 1) * width)
      .toString('hex'),
  );
  if (commits.some((commit) => isUncommitted(commit))) {
    return undefined;
  }
  const groups: BlameGroup[] = [];
  let next = 1;
  for (let at = headerBytes; at < commitsAt; at += groupBytes) {
    const group = decodeGroup(bytes, at, commits, paths);
    if (group === undefined || group.finalLine !== next) {
      return undefined;
    }
    groups.push(group);
    next += group.count;
  }
  return next - 1 === lineCount ? { lineCount, groups } : undefined;
}
