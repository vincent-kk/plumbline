import * as vscode from 'vscode';
import { findComparison } from './tabs/findComparison';
import { focusGroup } from './tabs/focusGroup';

/** Keeps the tab in front, as a double click on it does. */
const KEEP_COMMAND = 'workbench.action.keepEditor';
/** Pins it. */
const PIN_COMMAND = 'workbench.action.pinEditor';
/** Moves it within its group, to a place that is counted from 1. */
const MOVE_COMMAND = 'moveActiveEditor';

/** Closes a tab, and tells whether it is gone. VS Code refuses with an error to close one that the user closed or moved meanwhile. */
const close = async (tab: vscode.Tab) => {
  try {
    return await vscode.window.tabGroups.close(tab, true);
  } catch {
    return false;
  }
};

/**
 * Opens a comparison of several files in the place of another one, and never has both open: what VS Code does with each document takes
 * longer the more are open. VS Code itself puts it in the place of a tab that was not kept. Another one is closed before.
 * @param from - The title of the other one. Without such a tab the new one is only opened.
 * @param to - The title of the new one.
 * @param open - Opens it. Whatever can fail is over by then, since the other one is gone.
 * @returns Whether it was opened; not when the other one could not be closed, which stays as it is.
 */
export async function openInPlaceOf(
  from: string,
  to: string,
  open: () => Promise<unknown>,
): Promise<boolean> {
  const tab = findComparison(from);
  if (tab === undefined) {
    await open();
    return true;
  }
  const { group, isPinned, isPreview } = tab;
  const { tabGroups } = vscode.window;
  if (isPreview) {
    await focusGroup(group);
    await open();
    return true;
  }
  const place = group.tabs.indexOf(tab) + 1;
  if (!(await close(tab))) {
    return false;
  }
  // It went with its only tab, unless it was the last one.
  if (tabGroups.all.includes(group)) {
    await focusGroup(group);
  }
  await open();
  // The user can have gone to another tab meanwhile, which none of the commands may touch.
  const { activeTabGroup } = tabGroups;
  if (activeTabGroup.activeTab?.label.startsWith(to)) {
    const { executeCommand } = vscode.commands;
    await executeCommand(isPinned ? PIN_COMMAND : KEEP_COMMAND);
    if (activeTabGroup === group) {
      const move = { to: 'position', by: 'tab', value: place };
      await executeCommand(MOVE_COMMAND, move);
    }
  }
  return true;
}
