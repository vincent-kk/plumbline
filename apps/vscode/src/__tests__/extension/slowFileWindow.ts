// Window checks of a slow file (card len-17): while a streamed blame runs, the lines
// that arrived show their commits and the others nothing; the finished table
// is stored; hidden slow files pile up and are cancelled. The blame engine's streamed
// output is slowed by the test-only command `plumbline.test.paceStreams`.
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { documentOf, open, until } from './windowHelpers';

const PACE = 'plumbline.test.paceStreams';
const LINES = 3000;
const COMMITS = 60;
const FILES = [
  'slow-a.txt',
  'slow-b.txt',
  'slow-c.txt',
  'slow-d.txt',
  'slow-e.txt',
];

/** The file after `commits` commits: commit k rewrote every line whose index is k modulo 60. */
const version = (commits: number) =>
  Array.from({ length: LINES }, (_, i) =>
    i % COMMITS < commits ? `line ${i + 1} v${i % COMMITS}` : `line ${i + 1}`,
  ).join('\n') + '\n';

/** Checks partial display, storing after the stream, and the cancel of piled-up work. */
export async function checkSlowFileWindow(): Promise<void> {
  const repository = TestRepository.create();
  try {
    for (let commit = 1; commit <= COMMITS; commit++) {
      for (const file of FILES) {
        repository.write(file, version(commit));
      }
      repository.commit(`commit ${commit}`);
    }
    repository.run([
      'worktree',
      'add',
      '-q',
      '--detach',
      repository.sibling('slow-wt'),
      'HEAD',
    ]);
    await vscode.commands.executeCommand(PACE, {
      delayMs: 40,
      sliceBytes: 2048,
    });
    const a = path.join(repository.root, FILES[0]!);

    // Line 1 belongs to the oldest commit, whose groups git streams last.
    await open(a, 0);
    const partial = await until(
      'a partial table with the cursor line still loading',
      (s) => {
        const d = documentOf(s, a);
        return d?.arrivedLines !== undefined &&
          d.arrivedLines > 0 &&
          d.arrivedLines < LINES &&
          d.lineEndText === undefined &&
          d.status === 'Loading blame'
          ? d
          : undefined;
      },
    );
    assert.equal(partial.source, undefined);
    await until(
      'the streamed answer',
      (s) => documentOf(s, a)?.source === 'git',
      60000,
    );
    await until(
      'the line-end text of line 1',
      (s) => documentOf(s, a)?.lineEndText !== undefined,
    );

    // The finished table was stored: another worktree reads it from the cache.
    const linked = path.join(repository.sibling('slow-wt'), FILES[0]!);
    await open(linked, 0);
    await until(
      'the stored table in the linked worktree',
      (s) => documentOf(s, linked)?.source === 'cache',
    );

    // Four slow files opened in turn: hidden work beyond two is cancelled.
    const before = (await until('a scheduler state', (s) => s.scheduler))
      .piledUp;
    for (const file of FILES.slice(1)) {
      await open(path.join(repository.root, file), 0);
    }
    // Which one it is depends on the order in which their files are found.
    await until(
      'piled-up work whose document forgot its record',
      (s) =>
        s.scheduler.piledUp > before &&
        FILES.slice(1, 4).some(
          (file) =>
            documentOf(s, path.join(repository.root, file)) === undefined,
        ),
    );
  } finally {
    await vscode.commands.executeCommand(PACE, {
      delayMs: 0,
      sliceBytes: 65_536,
    });
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}
