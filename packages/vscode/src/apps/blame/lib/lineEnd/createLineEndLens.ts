import * as vscode from 'vscode';
import { isUncommitted } from '@plumbline/core/tools/blame-engine';
import type { Sha } from '@plumbline/core/tools/git';
import type { LocatedFile } from '@plumbline/core/tools/repo';
import { PRESENTATION } from '../../constants/presentation';
import type { DocumentRecord } from '../../types/documentRecord';
import type { BlameDependencies } from '../../types/blameDependencies';
import { lineEndText } from '../format/lineEndText';
import { uncommittedText } from '../format/uncommittedText';
import { changedAt } from '../rules/changedAt';
import { groupOfLine } from '../rules/groupOfLine';

/**
 * Creates the line-end blame of the cursor line: one decoration after the line's end,
 * from the answer or, while a slow blame streams, from the groups that arrived. An edited document shows its moved or
 * unsaved-text table (card `bl-11`). It clears on a line without an answer, or a cursor
 * move. Beside the column of commits there is none, which would say the same twice.
 * @param records - The open documents' records, by URI; `render` writes the record's
 *   line end, decoration count and time to first text.
 * @param hasColumn - Tells whether an editor has that column.
 * @returns `render`, which draws one editor, and `dispose`.
 */
export function createLineEndLens(
  deps: Pick<BlameDependencies, 'commits' | 'nowSeconds'>,
  records: ReadonlyMap<string, DocumentRecord>,
  hasColumn: (editor: vscode.TextEditor) => boolean,
): vscode.Disposable & { render(editor: vscode.TextEditor): Promise<void> } {
  const decoration = vscode.window.createTextEditorDecorationType({
    after: {
      color: new vscode.ThemeColor(PRESENTATION.lineEndColor),
      margin: PRESENTATION.lineEndMargin,
    },
    rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
  });
  /** The editors that have a text. */
  const filled = new WeakSet<vscode.TextEditor>();
  /** Gives the text of a line of a commit, and nothing while its author is not known. */
  const textOf = async (
    commit: Sha,
    record: DocumentRecord,
    { worktree }: LocatedFile,
    document: vscode.TextDocument,
  ) => {
    if (isUncommitted(commit)) {
      const now = deps.nowSeconds();
      return uncommittedText(now, changedAt(record, document.isDirty, now));
    }
    const infos = await deps.commits.read(worktree, [commit]);
    const info = infos.ok ? infos.value.get(commit) : undefined;
    return info && lineEndText(info, deps.nowSeconds());
  };
  const render = async (editor: vscode.TextEditor) => {
    const key = editor.document.uri.toString();
    const record = records.get(key);
    const line = editor.selection.active.line;
    const draw = (ranges: vscode.DecorationOptions[]) => {
      editor.setDecorations(decoration, ranges);
      if (record !== undefined) {
        record.decorationRanges = ranges.length;
      }
    };
    const clear = () => {
      draw([]);
      filled.delete(editor);
      if (record !== undefined) {
        record.lineEnd = undefined;
      }
    };
    if (hasColumn(editor)) {
      if (filled.has(editor)) {
        clear();
      }
      return;
    }
    const commitNow = () => groupOfLine(record, editor.document, line)?.commit;
    const commit = commitNow();
    if (record?.file === undefined || commit === undefined) {
      clear();
      return;
    }
    if (record.lineEnd?.line !== line) {
      clear();
    }
    const isOutdated = () =>
      records.get(key) !== record ||
      editor.selection.active.line !== line ||
      hasColumn(editor) ||
      commitNow() !== commit;
    const text = await textOf(commit, record, record.file, editor.document);
    if (text === undefined || isOutdated()) {
      return;
    }
    const end = editor.document.lineAt(line).range.end;
    draw([
      {
        range: new vscode.Range(end, end),
        renderOptions: { after: { contentText: text } },
      },
    ]);
    filled.add(editor);
    record.lineEnd = { line, text };
    record.firstTextMs ??= performance.now() - record.shownAt;
  };
  return { render, dispose: () => decoration.dispose() };
}
