import * as vscode from 'vscode';

/** Stands for the comparison that was opened last. An earlier one waits no longer, for its tab may be gone. */
let last: object | undefined;

const activeTab = () => vscode.window.tabGroups.activeTabGroup.activeTab;

/**
 * Prepares to wait until VS Code has drawn a comparison of several files. Call it right before the comparison is opened: an
 * editor that shows one of its documents already is one of another tab, or of the comparison that is replaced.
 * @param title - The title of its tab.
 * @param documents - Its documents.
 * @returns What waits, to be called once the comparison is open. It tells whether one of the documents was drawn while the
 *   tab was the active one, and waits no longer once the user went elsewhere, closed the tab or opened another comparison.
 */
export function waitForDrawing(
  title: string,
  documents: readonly vscode.Uri[],
): () => Promise<boolean> {
  const own = {};
  last = own;
  const before = new Set(vscode.window.visibleTextEditors);
  const names = new Set(documents.map(String));
  return () =>
    new Promise((done) => {
      const tab = activeTab();
      // VS Code adds the number of files to the title. The user can have gone elsewhere while it opened.
      const isOwn = tab?.label.startsWith(title) === true;
      const heard: vscode.Disposable[] = [];
      const look = () => {
        const isLeft = !isOwn || last !== own || activeTab() !== tab;
        const isDrawn = vscode.window.visibleTextEditors.some(
          (one) => !before.has(one) && names.has(String(one.document.uri)),
        );
        if (isLeft || isDrawn) {
          heard.forEach((one) => one.dispose());
          done(!isLeft);
        }
      };
      heard.push(
        vscode.window.onDidChangeVisibleTextEditors(look),
        vscode.window.tabGroups.onDidChangeTabs(look),
        vscode.window.tabGroups.onDidChangeTabGroups(look),
      );
      look();
    });
}
