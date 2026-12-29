import type { FileBlame } from '../../types/fileBlame';
import type { LineEdit } from '../../types/lineEdit';
import { joinUpwards } from './utils/joinUpwards';
import { rebuildTable } from './utils/rebuildTable';

/**
 * Moves a blame table along line edits without running git. Edits apply in array
 * order, each in the coordinates the previous ones left. Inserted lines are
 * uncommitted, and a kept line keeps the commit it had. Where the edited text repeats
 * a line, git's diff may pair it with another copy, so a real blame can give it another
 * commit; the result answers only until that blame arrives and is never stored.
 *
 * Edits that run up the text, as those of one change event do, are done in one pass over the table: a
 * replacement in a whole file can have a thousand of them, and the user waits while they are followed.
 * @param blame - The table of the text before the edits.
 * @param edits - Edits in application order; `start` and `removed` are clamped to the
 *   line count the previous edits left.
 * @returns A new table for the edited text; `blame` is not changed.
 */
export function shiftBlame(
  blame: FileBlame,
  edits: readonly LineEdit[],
): FileBlame {
  let table = blame;
  let rest = edits;
  while (rest.length > 0) {
    const { joined, taken } = joinUpwards(rest, table.lineCount);
    table = rebuildTable(table, joined);
    rest = rest.slice(taken);
  }
  return table;
}
