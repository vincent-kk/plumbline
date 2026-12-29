// Window checks of the line end, run by extensionLifecycle.ts inside the extension host. The
// repositories come from the scripted test repository helper; the lens state comes
// from the command the extension registers in test mode only.
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import {
  blamedText,
  documentOf,
  hoverText,
  numbered,
  open,
  pause,
  snapshot,
  until,
  type Snapshot,
} from './windowHelpers';

/** The user that the repository of this check is given, and the end of a line that was changed a moment ago. */
const USER = 'Synthetic User';
const UNCOMMITTED_NOW = 'You, just now · Not committed yet';

/**
 * Checks the line end in a window: no git before a file is shown, the line end and its
 * hover, a cached answer in a second worktree, the watch on a commit, `checkout -b`
 * and a remote `update-ref`, an edited line shown uncommitted, a working tree blame after
 * a save, and a 50,000-line file that opens without freezing the extension host.
 * @param log - Receives measurement lines.
 */
export async function checkLineEndWindow(
  log: (line: string) => void,
): Promise<void> {
  const repository = TestRepository.create();
  try {
    repository.run(['config', 'user.name', USER]);
    repository.write('f.txt', numbered(5));
    repository.commit('Seed the file');
    const file = path.join(repository.root, 'f.txt');

    await open(file, 1);
    const first = await until('the first line end', (s) => blamedText(s, file));
    assert.match(first, /^Synthetic Author, .+ ago · Seed the file$/);
    log(
      `first-open ms=${documentOf(await snapshot(), file)?.firstTextMs?.toFixed(1)} lines=5`,
    );

    const lineEnd = await hoverText(file, 1, 'line 2 original'.length);
    assert.match(
      lineEnd,
      /\*\*Synthetic Author\*\*.+\*\d+ \w+ ago \(\w{3} \d{1,2}, \d{4}\)\*/,
    );
    assert.equal(
      await hoverText(file, 1, 3),
      '',
      'a hover answered inside the text',
    );

    repository.run([
      'worktree',
      'add',
      '-q',
      '--detach',
      repository.sibling('linked'),
    ]);
    const linkedFile = path.join(repository.sibling('linked'), 'f.txt');
    await open(linkedFile, 1);
    await until('the cached line end', (s) => blamedText(s, linkedFile));
    const cached = documentOf(await snapshot(), linkedFile);
    assert.equal(cached?.source, 'cache');
    log(`cached-open ms=${cached?.firstTextMs?.toFixed(1)} lines=5`);

    await open(file, 1);
    for (const [label, change] of [
      [
        'commit',
        () => {
          repository.write('f.txt', numbered(5, { 2: 'line 2 changed' }));
          repository.commit('Change line two');
        },
      ],
      ['checkout -b', () => repository.run(['checkout', '-q', '-b', 'topic'])],
      [
        'update-ref',
        () =>
          repository.run([
            'update-ref',
            'refs/remotes/origin/main',
            repository.head(),
          ]),
      ],
    ] as const) {
      const before = (await snapshot()).watchChanges;
      const started = Date.now();
      change();
      await until(`the watch on ${label}`, (s) => s.watchChanges > before);
      log(`watch ${label} ms=${Date.now() - started}`);
    }
    // An edit before the window has read the changed file again could not be saved.
    const { document } = await open(file, 1);
    await until(
      'the changed file to be read again',
      () => document.getText().includes('line 2 changed') || undefined,
    );
    // Reloading the changed file can move the cursor, so put it back on line 2.
    await open(file, 1);
    await until('the line end after the commit', (s) =>
      documentOf(s, file)?.lineEndText?.endsWith('· Change line two'),
    );

    const editor = await open(file, 3);
    await until(
      'the line end of line 4',
      (s) => documentOf(s, file)?.decorations === 1,
    );
    await editor.edit((edit) =>
      edit.insert(new vscode.Position(3, 0), 'unsaved '),
    );
    await until('the edited line uncommitted in the moved table', (s) => {
      const d = documentOf(s, file);
      return d?.source === 'unsaved' && d.lineEndText === UNCOMMITTED_NOW;
    });
    assert.ok(await editor.document.save(), 'the edit was not saved');
    const saved = await until('the working tree line end', (s) => {
      const d = documentOf(s, file);
      return d?.source === 'working-tree' ? blamedText(s, file) : undefined;
    });
    assert.equal(saved, UNCOMMITTED_NOW);
    const mark = await hoverText(
      file,
      3,
      editor.document.lineAt(3).text.length,
    );
    assert.match(mark, /\*\*Synthetic User \(You\)\*\*[^]*Not committed yet/);

    repository.run(['checkout', '--', 'f.txt']);
    await until('the HEAD answer after git checkout --', (s) => {
      const d = documentOf(s, file);
      return d?.source !== undefined && d.source !== 'working-tree';
    });
    await open(file, 3);
    await until('the restored line end', (s) =>
      documentOf(s, file)?.lineEndText?.endsWith('· Seed the file'),
    );

    const linked = repository.adopt('linked');
    const linkedUri = vscode.Uri.file(linkedFile).toString();
    const beforeCommit = linked.head();
    await open(linkedFile, 1);
    linked.write('other.txt', 'other\n');
    const afterCommit = linked.commit('Unrelated in linked');
    const rechecksBefore = ({ rechecks }: Snapshot) =>
      rechecks.filter((one) => one === `${linkedUri} ${beforeCommit}`).length;
    // On a busy machine the commit can take longer than the wait for a recheck, which rightly runs at the old HEAD then.
    const ranByThen = await until('the new HEAD', (s) =>
      documentOf(s, linkedFile)?.head === afterCommit
        ? rechecksBefore(s)
        : undefined,
    );
    const atTheEnd = await until('the recheck at the new HEAD', (s) =>
      s.rechecks.includes(`${linkedUri} ${afterCommit}`)
        ? rechecksBefore(s)
        : undefined,
    );
    assert.equal(
      atTheEnd,
      ranByThen,
      'a recheck ran for the HEAD before the commit once the new one was known',
    );

    repository.write('big.txt', numbered(50000));
    repository.commit('Add a large file');
    const big = path.join(repository.root, 'big.txt');
    const opened = Date.now();
    await open(big, 25000);
    let slowest = 0;
    while (blamedText(await snapshot(), big) === undefined) {
      const ping = Date.now();
      await snapshot();
      slowest = Math.max(slowest, Date.now() - ping);
      assert.ok(
        Date.now() - opened < 30000,
        'the large file showed no line end within 30 s',
      );
      await pause(25);
    }
    const bigDocument = documentOf(await snapshot(), big);
    assert.ok(
      (bigDocument?.decorations ?? 0) <= 1,
      'more than one line-end decoration',
    );
    assert.ok(slowest < 1000, `the extension host stalled for ${slowest} ms`);
    log(
      `large-open ms=${bigDocument?.firstTextMs?.toFixed(1)} lines=50000 slowest-roundtrip ms=${slowest}`,
    );
  } finally {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}
