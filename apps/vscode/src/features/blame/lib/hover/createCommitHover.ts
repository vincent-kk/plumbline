import * as vscode from 'vscode';
import { HOVER_SELECTOR } from '../../constants/fileSelector';
import { POLICY } from '../../constants/policy';
import type { DocumentStore } from '../documents/createDocumentStore';
import type { PullWatch } from '../pulls/createPullWatch';
import { shouldHover } from '../rules/shouldHover';
import { within } from './reads/within';
import type { HoverViews } from './createHoverView';
import type { LineCards } from './createLineCards';

/**
 * Registers the hover of a line's blame, at the end of the cursor line, over its line-end text (card `len-6`) or over its place in
 * the column of commits.
 * @param cardOf - Makes the card of a line.
 * @param answersEveryLine - Tells whether whole-file blame is on.
 * @param hasColumn - Tells whether an editor has the column of commits.
 * @param views - Gives the view the hover was asked for in.
 * @param lookUpPull - Has the pull request of a hovered commit looked up; the hover does not wait for it.
 * @param enter - Reads a version of a file that nobody was in yet. The first hover there waits for it no longer than for a card.
 */
export function createCommitHover(
  cardOf: LineCards,
  answersEveryLine: () => boolean,
  hasColumn: (editor: vscode.TextEditor) => boolean,
  views: HoverViews,
  lookUpPull: PullWatch['hover'],
  enter: DocumentStore['enter'],
): vscode.Disposable {
  return vscode.languages.registerHoverProvider(HOVER_SELECTOR, {
    provideHover: async (document, position) => {
      const uri = document.uri.toString();
      const { line } = position;
      const { text } = document.lineAt(line);
      const editors = vscode.window.visibleTextEditors.filter(
        (editor) => editor.document === document,
      );
      // VS Code calls every place in the column the beginning of its line, as it does the left half of the first letter.
      const isInColumn = position.character === 0 && editors.some(hasColumn);
      const isAnswered =
        answersEveryLine() ||
        editors.some(({ selection }) => selection.active.line === line);
      if (!isInColumn && !shouldHover(text, position.character, isAnswered)) {
        return undefined;
      }
      const entering = enter(document);
      if (entering !== undefined) {
        await within(entering, POLICY.hoverAnswerMs);
      }
      const card = await cardOf({
        ...{ document, isInEditor: true, line },
        viewOf: (commit) => views.take({ uri, line, commit }),
        onCommit: (wt, commit) => lookUpPull(uri, wt, commit),
      });
      const at = new vscode.Position(line, isInColumn ? 0 : text.length);
      return card && new vscode.Hover(card, new vscode.Range(at, at));
    },
  });
}
