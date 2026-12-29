// Window check of Open Commit where VS Code has no file ready within the second that it waits before it brings one into sight.
// It looks at the editors that are drawn: an editor that VS Code could not open has a tab with the right title too.
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import {
  documentOf,
  numbered,
  open,
  pathInWindow,
  pause,
  revisionDrawn,
  tabShown,
  until,
} from './windowHelpers';

/** More than Open Commit opens at once. */
const FILES = 1_200;
/** The line that is asked for, from 1. It is not in sight while the file is at its top. */
const LINE = 180;
const LINES = 200;
/**
 * A file whose lines are turned around, which VS Code compares for longer than its second however quiet the machine is, and one
 * that the commit deletes, which waits for it. Without them the check would find the fault on a busy machine only.
 */
const SLOW = 910;
const SLOW_LINES = 20_000;
const DELETED = 920;

/** How often the commit is opened anew when Open Commit answered before it could be left. */
const TRIES = 10;

const nameOf = (at: number) => `f${String(at).padStart(4, '0')}.txt`;

/**
 * Opens a commit and goes to another file as soon as the tab of the commit is there.
 * @param title - The beginning of the title of that tab.
 * @returns Whether Open Commit had not answered by then. It asks for the place once its answer is there and a file is drawn, and nothing
 *   takes that request back, so a run that left later tells nothing.
 */
async function leaveBeforeAnswer(
  press: () => Thenable<unknown>,
  title: string,
  other: string,
): Promise<boolean> {
  await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  let isAnswered = false;
  const pressed = press().then(() => {
    isAnswered = true;
  });
  await tabShown(title);
  await open(other, 0);
  const isInTime = !isAnswered;
  await pressed;
  return isInTime;
}

/** Opens a commit of many files at one of them, again, with all files, and leaves it before it is drawn. */
export async function checkOpenManyWindow(): Promise<void> {
  const repository = TestRepository.create();
  try {
    const names = Array.from({ length: FILES }, (_, at) => nameOf(at));
    names.forEach((name) => repository.write(name, numbered(LINES)));
    const lines = numbered(SLOW_LINES).trimEnd().split('\n');
    repository.write(nameOf(SLOW), `${lines.join('\n')}\n`);
    repository.write('other.txt', 'other\n');
    repository.commit('Seed');
    const edits = { [LINE]: `line ${LINE} changed` };
    names.forEach((name) => repository.write(name, numbered(LINES, edits)));
    repository.write(nameOf(SLOW), `${lines.reverse().join('\n')}\n`);
    fs.rmSync(path.join(repository.root, nameOf(DELETED)));
    const commit = repository.commit('Change them all');
    const pressed = nameOf(900);
    const file = path.join(repository.root, pressed);
    const link = { uri: vscode.Uri.file(file).toString(), line: LINE, commit };
    const press = () =>
      vscode.commands.executeCommand('plumbline.commit.open', link);

    await open(file, 0);
    await until('the line end of the file', (s) =>
      documentOf(s, file)?.lineEndText?.includes('Seed'),
    );
    await press();
    await revisionDrawn('Open Commit', pressed, LINE);
    // Its editors are there already, and are not those that are waited for.
    await press();
    await revisionDrawn('Open Commit once more', pressed, LINE);

    const other = path.join(repository.root, 'other.txt');
    let tries = 0;
    while (!(await leaveBeforeAnswer(press, commit.slice(0, 7), other))) {
      tries += 1;
      assert.ok(
        tries < TRIES,
        'Open Commit answered before the commit could be left',
      );
    }
    await pause(4_000);
    const shown = vscode.window.activeTextEditor?.document.uri.fsPath;
    assert.equal(
      shown,
      pathInWindow(other),
      'the commit took the place of another tab',
    );
  } finally {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}
