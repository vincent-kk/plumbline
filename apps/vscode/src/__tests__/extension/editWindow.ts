// Window checks of an edited document (card bl-11): the table moves with every change
// at once, before the pause; after typing pauses the unsaved text is blamed; reverting the
// document brings the answer at HEAD back.
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import {
  documentOf,
  numbered,
  open,
  pause,
  snapshot,
  until,
} from './windowHelpers';

/** Waits until git was not started for a second, and gives how often it was. */
const restingRuns = async () => {
  let last = { runs: -1, since: Date.now() };
  return until('git to rest', ({ gitRuns: runs }) => {
    if (runs !== last.runs) {
      last = { runs, since: Date.now() };
    }
    return Date.now() - last.since >= 1000 ? runs : undefined;
  });
};

/** The lines a snapshot's `lineCommits` covers, and whether line 1 is uncommitted. */
const covered = (lineCommits: string | undefined) => {
  const groups = (lineCommits ?? '').split(' ').filter(Boolean);
  const lines = groups.reduce(
    (sum, g) => sum + Number(/\+(\d+):/.exec(g)?.[1]),
    0,
  );
  return {
    lines,
    topUncommitted: groups[0]?.startsWith('1+1:0000000') === true,
  };
};

/**
 * Types into a file whose blame takes long, pauses until the unsaved text is blamed, saves it and types again. Lines
 * without a table for a moment are a flicker in a small file, and empty for seconds in this one.
 */
async function checkLargeFile(repository: TestRepository): Promise<void> {
  repository.write('large.txt', numbered(6000));
  repository.commit('Seed the large file');
  const file = path.join(repository.root, 'large.txt');
  const editor = await open(file, 2);
  const source = async () => documentOf(await snapshot(), file)?.source;
  await until(
    'the blame of the large file',
    (s) => documentOf(s, file)?.source,
  );
  const letter = (edit: vscode.TextEditorEdit) =>
    edit.insert(new vscode.Position(0, 0), 'x');
  for (const what of ['after it was opened', 'after a save']) {
    for (let count = 0; count < 5; count++) {
      await editor.edit(letter);
      const next = Date.now() + 120;
      while (Date.now() < next) {
        assert.equal(await source(), 'unsaved', `no table ${what}`);
      }
    }
    const end = Date.now() + 3000;
    while (Date.now() < end) {
      assert.equal(await source(), 'unsaved', `no table in a pause ${what}`);
      await pause(10);
    }
    await editor.document.save();
    await until('the blame of the saved file', (s) => {
      const now = documentOf(s, file)?.source;
      assert.ok(now !== undefined, `no table while it is saved ${what}`);
      return now !== 'unsaved';
    });
  }
}

/** Checks the moved table, the unsaved text blame and the revert. */
export async function checkEditWindow(): Promise<void> {
  const repository = TestRepository.create();
  try {
    repository.write('e.txt', numbered(6));
    repository.commit('Seed');
    repository.write('e.txt', numbered(6, { 3: 'line 3 changed' }));
    repository.commit('Change three');
    const file = path.join(repository.root, 'e.txt');
    const editor = await open(file, 2);
    await until('the line end of line 3', (s) =>
      documentOf(s, file)?.lineEndText?.endsWith('· Change three'),
    );

    // A line that goes in at the top puts line 2 under the cursor until VS Code tells that the cursor moved too, and
    // the commit of the line there is read. It is read here, so that nothing is left to read then.
    editor.selection = new vscode.Selection(1, 0, 1, 0);
    await until('the line end of line 2', (s) =>
      documentOf(s, file)?.lineEndText?.endsWith('· Seed'),
    );
    editor.selection = new vscode.Selection(2, 0, 2, 0);
    await until('the line end of line 3 again', (s) =>
      documentOf(s, file)?.lineEndText?.endsWith('· Change three'),
    );
    const before = await restingRuns();
    const editedAt = Date.now();
    await editor.edit((edit) =>
      edit.insert(new vscode.Position(0, 0), 'top\n'),
    );
    const moved = await until('the moved table', (s) => {
      const d = documentOf(s, file);
      return d?.source === 'unsaved' && covered(d.lineCommits).topUncommitted
        ? { ...d, gitRuns: s.gitRuns }
        : undefined;
    });
    // The unsaved text is blamed only after a pause of 1,000 ms.
    assert.equal(moved.gitRuns, before, 'the table moved only after the pause');
    assert.match(moved.lineEndText ?? '', /· Change three$/);
    // The first letter comes while VS Code still calls the document clean, which must start nothing.
    while (Date.now() - editedAt < 800) {
      const now = await snapshot();
      const { source } = documentOf(now, file) ?? {};
      assert.deepEqual([source, now.gitRuns], ['unsaved', before]);
    }

    await editor.edit((edit) => {
      edit.insert(new vscode.Position(2, 0), 'a\n');
      edit.insert(new vscode.Position(6, 0), 'b\n');
    });
    const both = await until('two changes moved at once', (s) => {
      const d = documentOf(s, file);
      return d?.source === 'unsaved' ? covered(d.lineCommits) : undefined;
    });
    assert.equal(both.lines, editor.document.lineCount - 1);

    await until('the unsaved text blamed after the pause', (s) => {
      const d = documentOf(s, file);
      return (
        s.gitRuns > before &&
        d?.source === 'unsaved' &&
        covered(d.lineCommits).lines === 9
      );
    });

    await vscode.commands.executeCommand('workbench.action.files.revert');
    await until('the answer at HEAD after the revert', (s) => {
      const source = documentOf(s, file)?.source;
      return source === 'git' || source === 'cache';
    });
    await checkLargeFile(repository);
  } finally {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}
