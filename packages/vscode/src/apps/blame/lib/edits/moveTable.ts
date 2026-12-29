import { shiftBlame, type FileBlame } from '@plumbline/core/tools/blame-engine';
import { blameLineCount } from './blameLineCount';
import { toLineEdits, type TextChange } from './toLineEdits';

/**
 * Tells whether one change writes several lines in the place of most of a file. Lines in it can be the same as before,
 * as after 1,000 replacements, which VS Code joins, or with other line endings.
 */
const writesAnew = (changes: readonly TextChange[], lineCount: number) => {
  const [only, ...others] = changes;
  if (only === undefined || others.length > 0 || !only.text.includes('\n')) {
    return false;
  }
  const { end, start } = only.range;
  const replaced = end.line - start.line + (end.character > 0 ? 1 : 0);
  return replaced > 1 && replaced * 2 > lineCount;
};

/**
 * Moves a document's table along one change event (card `bl-14`).
 * @param blame - The table of the text before the event.
 * @param lineCount - The document's `lineCount` after the event.
 * @param lastLineEmpty - Whether the document's last line is empty after the event;
 *   blame does not count that line, so a table that got it from the edit loses it.
 * @returns The moved table, or `undefined` when its line count still differs from the
 *   document's and the table must not be shown, or when the change does not tell which lines are the same.
 */
export function moveTable(
  blame: FileBlame,
  changes: readonly TextChange[],
  lineCount: number,
  lastLineEmpty: boolean,
): FileBlame | undefined {
  if (writesAnew(changes, blame.lineCount)) {
    return undefined;
  }
  const moved = shiftBlame(blame, toLineEdits(changes));
  const fitted =
    lastLineEmpty && moved.lineCount === lineCount
      ? shiftBlame(moved, [{ start: lineCount - 1, removed: 1, inserted: 0 }])
      : moved;
  return fitted.lineCount === blameLineCount(lineCount, lastLineEmpty)
    ? fitted
    : undefined;
}
