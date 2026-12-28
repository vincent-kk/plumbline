import * as vscode from 'vscode';

/** The number of files, which VS Code adds to the title in the language of the user. */
const COUNT = /\d+\D*$/;

/**
 * Finds the tab of a comparison of several files by its title, since VS Code does not tell its address.
 * @param title - The title that it was opened with.
 * @returns One that is in front, first in the group with the focus, or else any other.
 */
export function findComparison(title: string): vscode.Tab | undefined {
  const { activeTabGroup, all } = vscode.window.tabGroups;
  const groups = [activeTabGroup, ...all];
  return [
    ...groups.flatMap(({ activeTab }) => activeTab ?? []),
    ...groups.flatMap(({ tabs }) => tabs),
  ].find(
    ({ label }) =>
      label.startsWith(title) && COUNT.test(label.slice(title.length)),
  );
}
