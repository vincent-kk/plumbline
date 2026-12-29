import type { BlameGroup, FileBlame } from '@plumbline/core/tools/blame-engine';

/** The last table of each list of groups. A drawing asks for it several times, and only a part of them follows an arrival. */
const made = new WeakMap<
  readonly BlameGroup[],
  { readonly count: number; readonly table: FileBlame }
>();

/**
 * The table of a blame still streaming: the groups that arrived, in final line order,
 * with gaps where lines have not arrived; `lineCommit` answers `undefined` there.
 * @param arrived - The groups in arrival order, to which more are only added; not changed.
 * @param lineCount - The file's line count.
 * @returns The same table as before while nothing more has arrived.
 */
export function partialTable(
  arrived: readonly BlameGroup[],
  lineCount: number,
): FileBlame {
  const last = made.get(arrived);
  if (last?.count === arrived.length && last.table.lineCount === lineCount) {
    return last.table;
  }
  const groups = [...arrived].sort((a, b) => a.finalLine - b.finalLine);
  const table = { lineCount, groups };
  made.set(arrived, { count: arrived.length, table });
  return table;
}
