import type { LineEdit } from '@plumbline/core/tools/blame-engine';
import { fromBottom } from './fromBottom';

/** A change of a VS Code change event, without the `vscode` types. */
export interface TextChange {
  readonly range: {
    readonly start: { readonly line: number; readonly character: number };
    readonly end: { readonly line: number; readonly character: number };
  };
  readonly text: string;
}

/**
 * Turns one change event's changes into line edits for `shiftBlame` (card `bl-11`):
 * whole lines inserted at a line start or deleted from line start to line start move
 * the table; any other change replaces the lines it touched with uncommitted lines.
 * The changes' ranges are in the document before the event, so the edits run from the
 * bottom of the document up and none moves another's coordinates.
 * @returns The edits in application order.
 */
export function toLineEdits(changes: readonly TextChange[]): LineEdit[] {
  return fromBottom(changes).map(({ range: { start, end }, text }) => {
    const breaks = text.split('\n').length - 1;
    if (start.character === 0 && end.character === 0) {
      if (start.line === end.line && text.endsWith('\n')) {
        return { start: start.line, removed: 0, inserted: breaks };
      }
      if (end.line > start.line && text === '') {
        return {
          start: start.line,
          removed: end.line - start.line,
          inserted: 0,
        };
      }
    }
    return {
      start: start.line,
      removed: end.line - start.line + 1,
      inserted: breaks + 1,
    };
  });
}
