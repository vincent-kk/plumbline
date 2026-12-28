import * as vscode from 'vscode';

/** VS Code has a command for each of the first eight groups and none that takes a number. */
const ORDINALS = [
  ...['First', 'Second', 'Third', 'Fourth'],
  ...['Fifth', 'Sixth', 'Seventh', 'Eighth'],
];

/**
 * Gives the focus to a group of tabs, where the next editor opens. A press of a button above a group does not do it.
 * A ninth group is left as it is.
 */
export async function focusGroup({
  isActive,
  viewColumn,
}: vscode.TabGroup): Promise<void> {
  const ordinal = ORDINALS[viewColumn - 1];
  if (!isActive && ordinal !== undefined) {
    const command = `workbench.action.focus${ordinal}EditorGroup`;
    await vscode.commands.executeCommand(command);
  }
}
