// Window checks of the hover's tools (card len-20) and of what it tells of the line; the commands
// that open something open its read-only revision document
// or diff, and the patch of a commit gets no lens record.
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import {
  documentOf,
  hoverText,
  numbered,
  open,
  readUntil,
  revisionDrawn,
  snapshot,
  tabShown,
  until,
} from './windowHelpers';

/** Waits until a revision document whose text contains `text` is open. */
async function revisionShown(step: string, text: string): Promise<void> {
  const shown = () =>
    vscode.workspace.textDocuments.find(
      (d) =>
        d.uri.scheme === 'plumbline-revision' && d.getText().includes(text),
    );
  await readUntil(shown, Boolean);
  const revisions = vscode.workspace.textDocuments
    .filter((d) => d.uri.scheme === 'plumbline-revision')
    .map((d) => `${d.uri.path}: ${JSON.stringify(d.getText().slice(0, 120))}`);
  assert.ok(
    shown() !== undefined,
    `${step}: no revision document with ${text}; open revisions ${revisions.join('; ')}`,
  );
}

/** Checks the tools of the hover and what the commands open. */
export async function checkHoverActionsWindow(): Promise<void> {
  const repository = TestRepository.create();
  try {
    repository.write('h.txt', numbered(5));
    repository.commit('Seed');
    repository.write('h.txt', numbered(5, { 2: 'line 2 changed' }));
    const changed = repository.commit('Change two');
    const file = path.join(repository.root, 'h.txt');
    await open(file, 1);
    await until('the line end of line 2', (s) =>
      documentOf(s, file)?.lineEndText?.endsWith('· Change two'),
    );
    const change = '- line 2 original\n+ line 2 changed';
    const hoverNow = () => hoverText(file, 1, 'line 2 changed'.length);
    // A hover waits only a moment for git, which starts slowly on Windows. What comes later is in the next one.
    const hover = await readUntil(hoverNow, (now) => now.includes(change));
    for (const text of [
      '](command:plumbline.commit.open?',
      '](command:plumbline.commit.copyId?',
      '](command:plumbline.line.openPreviousChange?',
      '](command:plumbline.commit.showInGraph?',
      '](command:plumbline.file.showHistory?',
      change,
    ]) {
      assert.ok(hover.includes(text), `the hover lacks ${text}: ${hover}`);
    }
    // The repository has no remote on GitHub, so nothing would open.
    assert.ok(!hover.includes('plumbline.commit.openOnGithub'), hover);
    // The comparison shows the same at its right.
    assert.ok(!hover.includes('plumbline.file.openAtCommit'), hover);

    const link = {
      uri: vscode.Uri.file(file).toString(),
      line: 1,
      commit: changed,
    };
    await vscode.commands.executeCommand('plumbline.commit.open', link);
    await tabShown(`${changed.slice(0, 7)} Change two`);
    await revisionDrawn('Open Commit', 'h.txt', 2);
    // Without this command the first file would be in sight, and nothing would fail.
    const commands = await vscode.commands.getCommands();
    assert.ok(commands.includes('_workbench.openMultiDiffEditor'));

    await open(file, 1);
    await vscode.commands.executeCommand('plumbline.commit.openPatch', link);
    await revisionShown('Open Commit as Patch', `commit ${changed}`);

    await open(file, 1);
    await vscode.commands.executeCommand('plumbline.file.openAtCommit', link);
    await revisionShown('Open File at This Commit', 'line 2 changed\nline 3');
    await tabShown(`h.txt (${changed.slice(0, 7)})`);

    await open(file, 1);
    await vscode.commands.executeCommand(
      'plumbline.line.openPreviousChange',
      link,
    );
    const isDiffOfOurs = () => {
      const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
      return (
        input instanceof vscode.TabInputTextDiff &&
        input.original.scheme === 'plumbline-revision' &&
        input.modified.scheme === 'plumbline-revision'
      );
    };
    assert.ok(
      await readUntil(isDiffOfOurs, Boolean),
      'no diff of the previous change opened',
    );

    await open(file, 1);
    const history = vscode.commands.executeCommand(
      'plumbline.file.showHistory',
      link,
    );
    let isOver = false;
    void history.then(() => (isOver = true));
    // The list comes once git has answered. Before that, and after the choice, this does nothing.
    const choose = async () => {
      await vscode.commands.executeCommand(
        'workbench.action.acceptSelectedQuickOpenItem',
      );
      return isOver;
    };
    await readUntil(choose, Boolean);
    // The tab of the file is in front until then. One that nobody waits for would come over the next check.
    await tabShown(`${changed.slice(0, 7)} Change two`);
    await revisionDrawn('File History', 'h.txt', 2);

    const documents = (await snapshot()).documents;
    assert.ok(
      documents.every(
        ({ uri }) => !decodeURIComponent(uri).includes('"kind":"commit"'),
      ),
      'the patch of a commit got a lens record',
    );
  } finally {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}
