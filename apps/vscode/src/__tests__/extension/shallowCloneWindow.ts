// Window check of a shallow clone: a line that is older than its end is told as that, and a file at a commit, which nothing else
// has blamed again, finds its commit once the clone is deepened.
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import {
  blamedText,
  hoverAt,
  numbered,
  open,
  readUntil,
  revisionDrawn,
  until,
} from './windowHelpers';

const CLONE_END = 'This clone ends at this commit';
const REVISION = 'plumbline-revision';

/** The files at a commit that are in sight. A hidden window calls none of them the active one. */
const shownVersions = () =>
  vscode.window.visibleTextEditors.filter(
    ({ document }) => document.uri.scheme === REVISION,
  );

/** Reads an old line in a clone of one commit, in the file and in the file at that commit, and deepens the clone. */
export async function checkShallowCloneWindow(): Promise<void> {
  const repository = TestRepository.create();
  try {
    repository.write('s.txt', numbered(5));
    repository.commit('Seed');
    repository.write('s.txt', numbered(5, { 2: 'line 2 changed' }));
    repository.commit('Change two');
    const clone = repository.adopt('shallow');
    const address = `file://${repository.root}`;
    repository.run(['clone', '-q', '--depth=1', address, clone.root]);

    const file = path.join(clone.root, 's.txt');
    const { document } = await open(file, 0);
    await until('the end of the clone at an old line', (s) =>
      blamedText(s, file)?.endsWith('· Change two'),
    );
    const cardOf = (at: vscode.TextDocument) =>
      hoverAt(at.uri, 0, at.lineAt(0).text.length);
    const card = await cardOf(document);
    assert.ok(card.includes(CLONE_END), `the hover does not say it: ${card}`);

    await vscode.commands.executeCommand('plumbline.file.openAtCommit');
    const [shown] = await readUntil(shownVersions, (found) => found.length > 0);
    assert.ok(shown, 'the file at the commit is not in sight');
    shown.selection = new vscode.Selection(0, 0, 0, 0);
    const version = shown.document;
    const uri = version.uri.toString();
    // The pointer has it read, as in a window without the focus nobody enters it.
    await cardOf(version);
    const versionTells = (title: string) =>
      until(`${title} in the file at the commit`, (s) =>
        s.documents
          .find((one) => one.uri === uri)
          ?.lineEndText?.endsWith(title),
      );
    await versionTells('· Change two');

    clone.run(['fetch', '-q', '--unshallow']);
    await versionTells('· Seed');
    const later = await cardOf(version);
    assert.ok(later.includes('Seed'), `the hover has not the commit: ${later}`);
    assert.ok(!later.includes(CLONE_END), `the hover still says it: ${later}`);

    await vscode.commands.executeCommand('plumbline.line.openPreviousChange', {
      ...{ uri, line: 1 },
    });
    await revisionDrawn('the comparison after the fetch', 's.txt', 2);
    const sides = await readUntil(shownVersions, (all) => all.length === 2);
    assert.equal(sides.length, 2, 'the comparison has not both sides');
  } finally {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}
