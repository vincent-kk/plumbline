// Window check of the selector: documents that are not files on disk
// (untitled, output, and a view of another scheme) start no git and get no record,
// decoration or hover. Run first, before any file is
// shown, so it also shows that activation alone starts no git.
import * as assert from 'node:assert/strict';
import * as vscode from 'vscode';
import { hoverAt, pause, snapshot } from './windowHelpers';

const TEXT = 'const answer = 42;\n';
const OTHER_SCHEME = 'plumbline-test-view';

/** Shows an untitled, an output and another-scheme document and checks nothing happens. */
export async function checkSchemeWindow(): Promise<void> {
  await pause(500);
  assert.equal(
    (await snapshot()).gitRuns,
    0,
    'git ran before a file document was shown',
  );
  const untitled = await vscode.workspace.openTextDocument({ content: TEXT });
  await vscode.window.showTextDocument(untitled);
  // A scheme of this test's own stands for the views of other extensions: only files, and the versions of
  // them that `sourceOf` knows, have a blame.
  const provider = vscode.workspace.registerTextDocumentContentProvider(
    OTHER_SCHEME,
    {
      provideTextDocumentContent: () => TEXT,
    },
  );
  const otherDocument = await vscode.workspace.openTextDocument(
    vscode.Uri.parse(`${OTHER_SCHEME}:/repo/f.txt`),
  );
  await vscode.window.showTextDocument(otherDocument, { preview: false });
  const channel = vscode.window.createOutputChannel('Plumbline window test');
  channel.append(TEXT);
  channel.show();
  try {
    await pause(1500);
    const state = await snapshot();
    assert.equal(
      state.gitRuns,
      0,
      'git ran for an output, an untitled document or one of another extension',
    );
    assert.ok(
      state.documents.every((d) => d.uri.startsWith('file:')),
      'a non-file document got a lens record',
    );
    for (const uri of [untitled.uri, otherDocument.uri]) {
      assert.equal(
        await hoverAt(uri, 0, TEXT.length - 1),
        '',
        `a hover answered on ${uri.scheme}`,
      );
    }
  } finally {
    channel.dispose();
    provider.dispose();
    await vscode.window.showTextDocument(untitled);
    await vscode.commands.executeCommand(
      'workbench.action.revertAndCloseActiveEditor',
    );
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  }
}
