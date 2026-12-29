// Window checks of the background recheck (cards km-3 and km-4): once per worktree,
// path and HEAD, and again after HEAD leaves and comes back, when the move ended the
// mask that the first recheck made.
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import {
  blamedText,
  documentOf,
  numbered,
  open,
  pause,
  snapshot,
  until,
  type Snapshot,
} from './windowHelpers';

/** Checks that a shown-again cached answer is rechecked once, and a returning HEAD again. */
export async function checkRecheckWindow(): Promise<void> {
  const repository = TestRepository.create();
  try {
    repository.write('F.txt', numbered(40));
    repository.write('G.txt', numbered(3));
    repository.commit('base');
    repository.run(['checkout', '-q', '-b', 'x']);
    fs.chmodSync(path.join(repository.root, 'F.txt'), 0o755);
    repository.run(['update-index', '--chmod=+x', 'F.txt']);
    const x1 = repository.commit('x chmod +x F');
    repository.run(['checkout', '-q', 'main']);
    repository.write('F.txt', numbered(40, { 8: 'line 8 changed' }));
    repository.commit('main changes 8');
    repository.write('F.txt', numbered(40));
    const revert = repository.commit('main reverts 8');
    repository.tick();
    repository.run(['merge', '-q', '--no-ff', '-m', 'merge x', 'x']);
    const merge = repository.head();
    repository.run([
      'worktree',
      'add',
      '-q',
      '--detach',
      repository.sibling('at-x1'),
      x1,
    ]);
    repository.run([
      'worktree',
      'add',
      '-q',
      '--detach',
      repository.sibling('at-x1-b'),
      x1,
    ]);
    const atX1 = path.join(repository.sibling('at-x1'), 'F.txt');
    const atX1b = path.join(repository.sibling('at-x1-b'), 'F.txt');
    const atMerge = path.join(repository.root, 'F.txt');
    const mergeSlot = `${vscode.Uri.file(atMerge).toString()} ${merge}`;
    const x1Slot = `${vscode.Uri.file(atX1b).toString()} ${x1}`;

    await open(atX1, 7);
    await until('the blame at x1', (s) => blamedText(s, atX1));
    await open(atMerge, 7);
    await until(
      'the mask after the first recheck',
      (s) => documentOf(s, atMerge)?.source === 'mask',
    );

    // A cached answer that the recheck confirms is not rechecked when shown again.
    await open(atX1b, 7);
    await until(
      'the cached answer at x1',
      (s) => documentOf(s, atX1b)?.source === 'cache',
    );
    await until('the recheck at x1', (s) => s.rechecks.includes(x1Slot));
    await open(atMerge, 7);
    await open(atX1b, 7);
    await pause(1500);
    assert.equal(
      (await snapshot()).rechecks.filter((slot) => slot === x1Slot).length,
      1,
      'a slot was rechecked twice',
    );

    // HEAD leaves the merge and comes back: the move ended the mask, so the recheck runs again.
    await open(atMerge, 7);
    repository.run(['checkout', '-q', '--detach', revert]);
    await until(
      'the answer at the revert',
      (s) => documentOf(s, atMerge)?.head === revert,
    );
    repository.run(['checkout', '-q', 'main']);
    // The record of the time before the move has the same HEAD and source, so wait for the
    // recheck too.
    const rechecksAtMerge = (s: Snapshot) =>
      s.rechecks.filter((slot) => slot === mergeSlot).length;
    await until('the mask after HEAD came back', (s) => {
      const d = documentOf(s, atMerge);
      return (
        d?.head === merge && d.source === 'mask' && rechecksAtMerge(s) >= 2
      );
    });
    assert.equal(rechecksAtMerge(await snapshot()), 2);

    // The same move with the file's editor closed: VS Code keeps the document, so the watch
    // still refreshes it when HEAD moves; another file of the worktree sees the other
    // HEAD, and the file opened again at the merge is rechecked and masked again.
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.run(['checkout', '-q', '--detach', revert]);
    const other = path.join(repository.root, 'G.txt');
    await open(other, 0);
    await until(
      'the other file at the revert',
      (s) => documentOf(s, other)?.head === revert,
    );
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.run(['checkout', '-q', 'main']);
    await open(atMerge, 7);
    await until('the mask when the closed file is opened again', (s) => {
      const d = documentOf(s, atMerge);
      return (
        d?.head === merge && d.source === 'mask' && rechecksAtMerge(s) >= 3
      );
    });
    assert.equal(rechecksAtMerge(await snapshot()), 3);
  } finally {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}
