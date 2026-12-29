import * as vscode from 'vscode';
import type { Reviewer } from '#vscode/features/pull-request/host';

/** How often it is pressed, and how long it waits after each, in milliseconds. */
const [PRESSES, WAIT_MS] = [50, 100];

/** Presses `Compare Code Only` until the comparison in front has none, for a press can come before its tab is there. */
export async function leaveOutComments({
  compareWithoutComments,
}: Pick<Reviewer, 'compareWithoutComments'>): Promise<void> {
  const isDone = () =>
    vscode.window.tabGroups.activeTabGroup.activeTab?.label.includes(
      'without comments',
    );
  for (let press = 0; press < PRESSES && !isDone(); press += 1) {
    await compareWithoutComments();
    await new Promise((done) => setTimeout(done, WAIT_MS));
  }
}
