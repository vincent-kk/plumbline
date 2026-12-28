import * as vscode from 'vscode';

/**
 * Tells which line of a document the user looks at, counted from 0: that of the cursor, or the first one in sight after
 * they scrolled away from it. Of several editors of it the active one counts.
 */
export function lineInSight(uri: string | undefined): number {
  const { activeTextEditor, visibleTextEditors } = vscode.window;
  const editor = [activeTextEditor, ...visibleTextEditors].find(
    (one) => one !== undefined && String(one.document.uri) === uri,
  );
  const cursor = editor?.selection.active.line ?? 0;
  const [first] = editor?.visibleRanges ?? [];
  const isSeen =
    first === undefined ||
    editor?.visibleRanges.some(
      ({ end, start }) => start.line <= cursor && cursor <= end.line,
    );
  return isSeen ? cursor : first.start.line;
}
