// Window check of a partial clone (card bl-10): the file waits with Blame deferred and no
// line end until the user runs Fetch Missing Objects and Blame.
import * as assert from 'node:assert/strict';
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
} from './windowHelpers';

/** Opens a file of a blob-less clone, checks the deferred state, then fetches and blames it. */
export async function checkDeferredFetchWindow(): Promise<void> {
  const source = TestRepository.create();
  const clones: TestRepository[] = [];
  try {
    source.write('big.txt', numbered(6));
    source.commit('Seed the file');
    source.write('big.txt', numbered(6, { 2: 'line 2 changed' }));
    source.commit('Change line two');
    source.run(['config', 'uploadpack.allowFilter', 'true']);
    source.run(
      [
        'clone',
        '-q',
        '--filter=blob:none',
        '--no-local',
        `file://${source.root}`,
        source.sibling('partial'),
      ],
      {
        cwd: path.dirname(source.root),
      },
    );
    clones.push(source.adopt('partial'));
    const file = path.join(source.sibling('partial'), 'big.txt');
    await open(file, 1);
    await until(
      'Blame deferred',
      (s) => documentOf(s, file)?.status === 'Blame deferred',
    );
    await pause(300);
    assert.equal(
      documentOf(await snapshot(), file)?.lineEndText,
      undefined,
      'a deferred file showed a line end',
    );
    await vscode.commands.executeCommand('plumbline.blame.fetchMissingObjects');
    const fetched = await until(
      'the line end after the fetch',
      (s) => {
        const document = documentOf(s, file);
        return blamedText(s, file) !== undefined ? document : undefined;
      },
      30000,
    );
    assert.match(fetched.lineEndText ?? '', /· Change line two$/);
    assert.equal(fetched.status, undefined);
  } finally {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    clones.forEach((clone) => clone.dispose());
    source.dispose();
  }
}
