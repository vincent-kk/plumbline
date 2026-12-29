import type { TextChange } from './toLineEdits';

/**
 * Puts the changes of one event in the order in which none moves another's place: from the bottom of the document up,
 * and in a line from its end. VS Code promises no order.
 */
export const fromBottom = (changes: readonly TextChange[]): TextChange[] =>
  changes.toSorted(
    ({ range: a }, { range: b }) =>
      b.start.line - a.start.line ||
      b.start.character - a.start.character ||
      b.end.line - a.end.line ||
      b.end.character - a.end.character,
  );
