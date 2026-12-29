// Window check of the user's own commits (card len-22): with a worktree user.email that
// equals the author mail in another case, the line end has a word for the author and the hover marks the name.
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { documentOf, hoverText, numbered, open, until } from './windowHelpers';

/** Checks the word at the line end and the mark behind the name in the hover. */
export async function checkYouWindow(): Promise<void> {
  const repository = TestRepository.create();
  try {
    repository.write('y.txt', numbered(3));
    repository.commit('Write it myself');
    repository.run(['config', 'user.email', 'AUTHOR@Example.invalid']);
    const file = path.join(repository.root, 'y.txt');
    const editor = await open(file, 1);
    const text = await until('the line end of line 2', (s) => {
      const lineEnd = documentOf(s, file)?.lineEndText;
      return lineEnd?.endsWith('· Write it myself') ? lineEnd : undefined;
    });
    assert.match(text, /^You, /);
    const hover = await hoverText(
      file,
      1,
      editor.document.lineAt(1).text.length,
    );
    assert.match(hover, /\*\*Synthetic Author \(You\)\*\*/);
  } finally {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}
