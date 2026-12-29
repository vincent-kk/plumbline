// Window check of the repository's ignore file (card bl-9): the note in the status bar,
// the blame that skips the listed commit, and the setting that turns it off.
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { blamedText, documentOf, numbered, open, until } from './windowHelpers';

/** Checks the note and the line end with the ignore file applied, then with the setting off. */
export async function checkIgnoreRevsWindow(): Promise<void> {
  const repository = TestRepository.create();
  const settings = vscode.workspace.getConfiguration('plumbline');
  try {
    repository.write('f.txt', numbered(5));
    repository.commit('Seed the file');
    repository.write('f.txt', numbered(5, { 3: 'LINE 3 REFORMATTED' }));
    const reformat = repository.commit('Reformat line three');
    repository.write('.git-blame-ignore-revs', `${reformat}\n`);
    const file = path.join(repository.root, 'f.txt');
    await open(file, 2);
    const applied = await until(
      'the line end with the ignore file applied',
      (s) => {
        const document = documentOf(s, file);
        return blamedText(s, file) !== undefined ? document : undefined;
      },
    );
    assert.equal(applied.note, 'Ignoring revisions');
    assert.equal(applied.statusIcon, 'eye-closed');
    assert.match(applied.lineEndText ?? '', /· Seed the file$/);
    await settings.update(
      'blame.useIgnoreRevsFile',
      false,
      vscode.ConfigurationTarget.Global,
    );
    const plain = await until('the line end with the setting off', (s) => {
      const document = documentOf(s, file);
      return document?.lineEndText?.endsWith('· Reformat line three')
        ? document
        : undefined;
    });
    assert.equal(plain.note, undefined);
  } finally {
    await settings.update(
      'blame.useIgnoreRevsFile',
      undefined,
      vscode.ConfigurationTarget.Global,
    );
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}
