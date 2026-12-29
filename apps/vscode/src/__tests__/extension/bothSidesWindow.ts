// Window checks of both sides of a comparison: the one that VS Code's git extension gives for a changed file, and ours of the
// previous change. A side is blamed once it is entered.
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import {
  hoverAt,
  numbered,
  open,
  readUntil,
  snapshot,
  until,
} from './windowHelpers';

/** The commands of VS Code that go to the left and to the right side. */
const LEFT = 'workbench.action.compareEditor.focusSecondarySide';
const RIGHT = 'workbench.action.compareEditor.focusPrimarySide';

const sideOf = (scheme: string, text: string) =>
  vscode.window.visibleTextEditors.find(
    ({ document }) =>
      document.uri.scheme === scheme && document.getText().includes(text),
  );

/** Waits for a side of the comparison that is open, enters it, and waits for the text at the end of a line. */
async function sideTells(
  way: string,
  [scheme, holds]: readonly [scheme: string, holds: string],
  line: number,
  wanted: string,
): Promise<vscode.TextDocument> {
  const side = await readUntil(() => sideOf(scheme, holds), Boolean);
  assert.ok(side, `no side ${scheme} with ${holds}`);
  const uri = side.document.uri.toString();
  if (way === LEFT) {
    // VS Code puts the user into the right side when it opens a comparison.
    const known = (await snapshot()).documents.map((one) => one.uri);
    assert.ok(!known.includes(uri), `${uri} was read before it was entered`);
  }
  await vscode.commands.executeCommand(way);
  side.selection = new vscode.Selection(line, 0, line, 0);
  if (!vscode.window.state.focused) {
    // No command reaches a side in a window without the focus of the keyboard, as in one that is hidden. The pointer does.
    await hoverAt(
      side.document.uri,
      line,
      side.document.lineAt(line).text.length,
    );
  }
  await until(`${wanted} on the side ${scheme}`, (s) =>
    s.documents.find((one) => one.uri === uri)?.lineEndText?.endsWith(wanted),
  );
  return side.document;
}

/** Enters each side of two comparisons, and reads the line end and a hover. */
export async function checkBothSidesWindow(): Promise<void> {
  const repository = TestRepository.create();
  try {
    repository.write('s.txt', numbered(5));
    repository.commit('Seed');
    repository.write('s.txt', numbered(5, { 2: 'line 2 changed' }));
    repository.commit('Change two');
    repository.write(
      's.txt',
      numbered(5, { 2: 'line 2 changed', 4: 'line 4 not committed' }),
    );
    const file = path.join(repository.root, 's.txt');
    const uri = vscode.Uri.file(file);
    await open(file, 3);
    await until('the line end of the file', (s) =>
      s.documents
        .find((one) => one.uri === uri.toString())
        ?.lineEndText?.endsWith('· Not committed yet'),
    );
    const atHead = uri.with({
      scheme: 'git',
      query: JSON.stringify({ path: uri.fsPath, ref: 'HEAD' }),
    });
    await vscode.commands.executeCommand('vscode.diff', atHead, uri, 'Changed');
    const old = await sideTells(
      ...([LEFT, ['git', 'line 4 original'], 1, '· Change two'] as const),
    );
    const hover = await hoverAt(old.uri, 1, old.lineAt(1).text.length);
    assert.ok(hover.includes('Change two'), `the hover of the left: ${hover}`);
    await sideTells(
      ...([RIGHT, ['file', 'line 4 not'], 3, '· Not committed yet'] as const),
    );

    await open(file, 1);
    await vscode.commands.executeCommand('plumbline.line.openPreviousChange');
    const ours = 'plumbline-revision';
    await sideTells(LEFT, [ours, 'line 2 original'], 1, '· Seed');
    await sideTells(RIGHT, [ours, 'line 2 changed'], 1, '· Change two');
  } finally {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
    await until('no record of a closed side', (s) =>
      s.documents.every((one) => !one.uri.startsWith('git:')),
    );
  }
}
