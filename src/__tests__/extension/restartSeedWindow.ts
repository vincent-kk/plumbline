// The first half of the restart check: the first session blames the files that
// PLUMBLINE_RESTART_FILES lists (separated by newlines) into the session's cache folder,
// and the pre-opened session reads one of them back (preopenedWindow.ts).
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { blamedText, open, readUntil, until } from './windowHelpers';

/** Counts the bytes that the cache of the session has on the disk. */
function storedBytes(): number {
  const folder = process.env.PLUMBLINE_TEST_CACHE_DIR ?? '';
  return fs
    .readdirSync(folder)
    .filter((name) => name.endsWith('.shard'))
    .map((name) => fs.statSync(path.join(folder, name)).size)
    .reduce((sum, size) => sum + size, 0);
}

/** Opens each listed file and waits until its entry is on the disk, which is some time after its line end is shown. */
export async function checkRestartSeedWindow(list: string): Promise<void> {
  for (const file of list.split('\n').filter(Boolean)) {
    const before = storedBytes();
    await open(file, 0);
    await until(`the line end of ${file} before the restart`, (s) =>
      blamedText(s, file),
    );
    const isStored = () => storedBytes() > before;
    assert.ok(
      await readUntil(isStored, Boolean),
      `the entry of ${file} was not stored`,
    );
  }
  await vscode.commands.executeCommand('workbench.action.closeAllEditors');
}
