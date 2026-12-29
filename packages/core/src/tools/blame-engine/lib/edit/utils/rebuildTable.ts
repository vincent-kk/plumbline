import type {
  BlameGroup,
  FileBlame,
} from '#core/tools/blame-engine/types/fileBlame';
import type { LineEdit } from '#core/tools/blame-engine/types/lineEdit';
import { mergeZeroGroups } from './mergeZeroGroups';

/** The digit that makes up the commit id of an uncommitted line. */
const ZERO_DIGIT = '0';
/** The width of an id where the table has none to go by. */
const ID_WIDTH = 40;

/**
 * Does edits in one pass over a table without changing it: removed lines go, inserted lines become an
 * uncommitted group, and the lines below move.
 * @param edits - Edits of the table's own lines that do not meet, the lowest first.
 */
export function rebuildTable(
  { groups, lineCount }: FileBlame,
  edits: readonly LineEdit[],
): FileBlame {
  const zero = ZERO_DIGIT.repeat(groups[0]?.commit.length ?? ID_WIDTH);
  const made: BlameGroup[] = [];
  let at = 0;
  let delta = 0;
  /** Takes the lines after `from`, up to `to`, as they are. */
  const keep = (from: number, to: number) => {
    for (let group = groups[at]; group !== undefined; group = groups[at]) {
      const end = group.finalLine + group.count - 1;
      const first = Math.max(group.finalLine, from + 1);
      const count = Math.min(end, to) - first + 1;
      if (count > 0) {
        const origLine = group.origLine + first - group.finalLine;
        made.push({ ...group, origLine, finalLine: first + delta, count });
      }
      if (end > to) {
        return;
      }
      at += 1;
    }
  };
  let from = 0;
  for (const { inserted, removed, start } of edits.toReversed()) {
    keep(from, start);
    if (inserted > 0) {
      const line = start + delta + 1;
      made.push({
        ...{ commit: zero, count: inserted },
        ...{ origLine: line, finalLine: line },
      });
    }
    from = start + removed;
    delta += inserted - removed;
  }
  keep(from, lineCount);
  return { lineCount: lineCount + delta, groups: mergeZeroGroups(made) };
}
