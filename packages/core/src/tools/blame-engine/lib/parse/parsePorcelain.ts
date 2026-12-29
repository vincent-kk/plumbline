import { splitLines, type Result } from '#core/tools/git';
import { BLAME_ERROR } from '../../constants/errorKinds';
import type { BlameGroup, FileBlame } from '../../types/fileBlame';
import {
  applyHeader,
  type CommitDetails,
  type GroupMarks,
} from './applyHeader';
import { buildGroup } from './buildGroup';
import { readGroupHeader } from './readGroupHeader';

const TRUNCATED = {
  ok: false,
  error: { kind: BLAME_ERROR.truncated },
} as const;

/** Applies header lines from `start` up to the next content line; -1 when none follows. */
const readToContent = (
  lines: Buffer[],
  start: number,
  details: CommitDetails,
  marks: GroupMarks,
) => {
  let index = start;
  while (index < lines.length && lines[index]![0] !== 0x09) {
    applyHeader(lines[index]!, details, marks);
    index += 1;
  }
  return index < lines.length ? index : -1;
};

/**
 * Reads `blame --porcelain` output strictly (card `bl-3`). Every group needs a valid
 * header, a content line per line, continuation lines with consecutive numbers of the
 * same commit, a known file name, and final lines that run from 1 to `lineCount`
 * without a gap; the output must end in LF.
 * @param lineCount - The blamed content's line count, from {@link countLines}.
 * @param requested - The requested path, which `origPath` is compared with.
 * @returns The table, or `truncated` when any check fails.
 */
export function parsePorcelain(
  output: Uint8Array,
  lineCount: number,
  requested: Uint8Array,
): Result<FileBlame, { kind: typeof BLAME_ERROR.truncated }> {
  const lines = splitLines(output);
  if (lines === undefined) {
    return TRUNCATED;
  }
  const commits = new Map<string, CommitDetails>();
  const groups: BlameGroup[] = [];
  let width: number | undefined;
  let next = 1;
  let index = 0;
  while (index < lines.length) {
    const header = readGroupHeader(lines[index]);
    width ??= header?.commit.length;
    if (
      header === undefined ||
      header.finalLine !== next ||
      header.commit.length !== width
    ) {
      return TRUNCATED;
    }
    const details = commits.get(header.commit) ?? {
      file: undefined,
      boundary: false,
      broken: false,
      previous: undefined,
    };
    const marks: GroupMarks = {
      previous: undefined,
      ignored: false,
      unblamable: false,
    };
    index = readToContent(lines, index + 1, details, marks);
    for (let k = 1; index !== -1 && k < header.count; k++) {
      const expected = `${header.commit} ${header.origLine + k} ${header.finalLine + k}`;
      index =
        lines[index + 1]?.toString('latin1') === expected
          ? readToContent(lines, index + 2, details, marks)
          : -1;
    }
    if (
      index === -1 ||
      details.file === undefined ||
      details.broken ||
      (details.previous !== undefined &&
        details.previous.commit.length !== width)
    ) {
      return TRUNCATED;
    }
    commits.set(header.commit, details);
    groups.push(buildGroup(header, details, marks, requested));
    next = header.finalLine + header.count;
    index += 1;
  }
  return next - 1 === lineCount
    ? { ok: true, value: { lineCount, groups } }
    : TRUNCATED;
}
