import type { MockInstance } from 'vitest';
import type * as vscode from 'vscode';
import { fire, window } from './fakeVscode';

/**
 * Has the tab of a comparison be the active one of the fake window. Call it before the comparison is opened: what opens one
 * looks at the tab as soon as the command has ended.
 * @param title - The title that it is opened with.
 */
export function showComparison(title: string): void {
  const group = { isActive: true, viewColumn: 1, tabs: [] as unknown[] };
  const label = `${title} (2 files)`;
  const activeTab = { label, isPreview: true, group };
  group.tabs.push(activeTab);
  window.tabGroups.activeTabGroup = { ...group, activeTab };
}

/**
 * Has the fake window draw the first file of the comparison that was opened last, after which its place comes into sight.
 * @param run - What stands for `vscode.commands.executeCommand`.
 */
export async function drawComparison(
  run: MockInstance<typeof vscode.commands.executeCommand>,
): Promise<void> {
  const { resources = [] } = (run.mock.calls.at(-1)?.[1] ?? {}) as {
    resources?: { modifiedUri: vscode.Uri }[];
  };
  window.visibleTextEditors = resources
    .slice(0, 1)
    .map(({ modifiedUri: uri }) => ({ document: { uri } }));
  fire('visibleEditors', undefined);
  await new Promise((done) => setTimeout(done));
}
