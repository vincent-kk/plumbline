import type {
  BlameGroup,
  FileBlame,
} from '#core/tools/blame-engine/types/fileBlame';
import type { LineEdit } from '#core/tools/blame-engine/types/lineEdit';
import { mergeZeroGroups } from '../../lib/edit/utils/mergeZeroGroups';

/** The digit that makes up the commit id of an uncommitted line. */
const ZERO_DIGIT = '0';

/** The part of `group` on lines 1 to `end`, as a list of zero or one group. */
const upTo = (group: BlameGroup, end: number): BlameGroup[] =>
  group.finalLine > end
    ? []
    : [{ ...group, count: Math.min(group.count, end - group.finalLine + 1) }];

/** The part of `group` after line `end`, moved by `delta` lines, as zero or one group. */
const after = (group: BlameGroup, end: number, delta: number): BlameGroup[] => {
  const from = Math.max(group.finalLine, end + 1);
  const count = group.finalLine + group.count - from;
  const origLine = group.origLine + from - group.finalLine;
  return count > 0
    ? [{ ...group, finalLine: from + delta, origLine, count }]
    : [];
};

/**
 * Applies one edit to a table without changing it: lines before the edit stay, removed
 * lines go, inserted lines become an uncommitted group, and later lines move by the
 * edit's line delta. Edits done one after another by this show what doing them together has to give.
 * @param blame - The table in the coordinates before the edit.
 * @param edit - `start` and `removed` are clamped to the table's line count; negative
 *   values count as 0.
 * @returns The table in the coordinates after the edit.
 */
export function applyEdit(blame: FileBlame, edit: LineEdit): FileBlame {
  const start = Math.max(0, Math.min(edit.start, blame.lineCount));
  const removed = Math.max(0, Math.min(edit.removed, blame.lineCount - start));
  const added = Math.max(0, edit.inserted);
  const delta = added - removed;
  const width = blame.groups[0]?.commit.length ?? 40;
  const inserted: BlameGroup[] =
    added > 0
      ? [
          {
            commit: ZERO_DIGIT.repeat(width),
            origLine: start + 1,
            finalLine: start + 1,
            count: added,
          },
        ]
      : [];
  return {
    lineCount: blame.lineCount + delta,
    groups: mergeZeroGroups([
      ...blame.groups.flatMap((group) => upTo(group, start)),
      ...inserted,
      ...blame.groups.flatMap((group) => after(group, start + removed, delta)),
    ]),
  };
}
