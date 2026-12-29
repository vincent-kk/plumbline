// Window check of the branch graph with the page of the product, in a real webview: that it hears the host, and that it goes
// to a commit that another view names.
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { createGraphTab } from '#vscode/features/graph/host';
import { addCommits } from '@plumbline/core/src/features/graph/data/__tests__/helpers/addCommits';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { until, type Message } from './graphCheck/openGraph';
import { blamedText, open, until as untilShown } from './windowHelpers';

/** More than a screen has rows, so that the first commit is out of sight when the graph opens at `HEAD`. */
const COMMITS = 120;

/** Has a command open the tab, or bring it to the front, and keeps what its page says from then on. */
async function heardAfter(command: string, ...given: readonly unknown[]) {
  await vscode.commands.executeCommand(command, ...given);
  const tab = await vscode.commands.executeCommand<
    ReturnType<typeof createGraphTab>
  >('plumbline.test.graph');
  const panel = tab.panel();
  assert.ok(panel, 'the command opened no tab');
  const said: Message[] = [];
  panel.webview.onDidReceiveMessage((value: Message) => said.push(value));
  return { panel, said };
}

/**
 * Checks that the page says which rows it shows, which it does only once it has drawn them, and that `Show in Graph` takes it
 * to a commit far below, with the tab closed and with the tab behind another one.
 */
export async function checkGraphPage(): Promise<void> {
  const first = await heardAfter('plumbline.graph.open');
  const visible = await until(
    'the rows on the screen',
    () => first.said.find(({ kind }) => kind === 'visible'),
    first.said,
  );
  assert.equal(visible.first, 0);
  first.panel.dispose();
  await checkGoing();
}

async function checkGoing(): Promise<void> {
  const repository = TestRepository.create();
  try {
    repository.write('old.txt', 'old');
    repository.commit('The first');
    addCommits(repository, COMMITS - 1, (at) => `Commit ${at}`);
    /** By their rows. */
    const commits = repository.text(['log', '--format=%H']).split('\n');
    const file = path.join(repository.root, 'old.txt');
    /** Presses it on a line of the file, and waits until the row of the commit is on the screen and unfolded. */
    const goTo = async (row: number) => {
      const commit = commits[row];
      await open(file, 0);
      // Only then is there a button to press.
      await untilShown('the line end of the file', (s) => blamedText(s, file));
      const link = { uri: vscode.Uri.file(file).toString(), commit };
      const went = await heardAfter('plumbline.commit.showInGraph', link);
      const { said } = went;
      const isShown = () => {
        const last = said.findLast(({ kind }) => kind === 'visible');
        const isInSight =
          Number(last?.first) <= row && row <= Number(last?.last);
        const isOpen = said.some(
          (one) => one.kind === 'details' && one.row === row,
        );
        return (isInSight && isOpen) || undefined;
      };
      await until(`row ${row} on the screen`, isShown, said);
      return went;
    };
    const { panel } = await goTo(COMMITS - 1);
    const again = await goTo(5);
    assert.equal(again.panel, panel, 'a second tab was opened');
    panel.dispose();
  } finally {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}
