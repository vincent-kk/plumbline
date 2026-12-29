import type { LineEdit } from '@plumbline/core/tools/blame-engine';
import { fromBottom } from './fromBottom';
import { toLineEdits, type TextChange } from './toLineEdits';

/**
 * As `toLineEdits`, but lines put in at the end of a line leave that line alone: they stand below it.
 * @param lineNow - Gives a line of the document after the event.
 */
export function wholeLineEdits(
  changes: readonly TextChange[],
  lineNow: (line: number) => string,
): LineEdit[] {
  let moved = 0;
  return fromBottom(changes)
    .reverse()
    .flatMap((change) => {
      const { range, text } = change;
      const { end, start } = range;
      const lines = text.split(/\r?\n/);
      const inserted = lines.length - 1;
      const isPoint =
        start.line === end.line && start.character === end.character;
      const at = start.line + moved;
      moved += inserted - (end.line - start.line);
      const isBelow =
        isPoint &&
        start.character > 0 &&
        /^\r?\n/.test(text) &&
        lineNow(at + inserted) === lines.at(-1);
      return isBelow
        ? [{ start: start.line + 1, removed: 0, inserted }]
        : toLineEdits([change]);
    })
    .reverse();
}
