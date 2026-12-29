// Window check of the Optimize Repository command (card git-8): it writes the commit
// graph with Bloom filters for the repository of the active file.
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { blamedText, numbered, open, readUntil, until } from './windowHelpers';

/** Runs the command on an open file and waits for the commit graph's Bloom filter chunk. */
export async function checkOptimizeWindow(): Promise<void> {
  const repository = TestRepository.create();
  try {
    repository.write('f.txt', numbered(3));
    repository.commit('Seed the file');
    const file = path.join(repository.root, 'f.txt');
    await open(file, 0);
    await until('the line end before optimizing', (s) => blamedText(s, file));
    const graph = path.join(
      repository.root,
      '.git',
      'objects',
      'info',
      'commit-graph',
    );
    assert.equal(
      fs.existsSync(graph),
      false,
      'a commit graph existed before the command',
    );
    await vscode.commands.executeCommand('plumbline.repository.optimize');
    assert.ok(
      await readUntil(() => fs.existsSync(graph), Boolean),
      'Optimize Repository wrote no commit graph',
    );
    assert.ok(
      fs.readFileSync(graph).includes('BIDX'),
      'the commit graph has no Bloom filter index',
    );
  } finally {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}
