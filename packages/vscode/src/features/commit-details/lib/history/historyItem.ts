import * as vscode from 'vscode';
import { ROW_CONTEXT } from '../../constants/views';
import type { HistoryNode } from '../../types/history';
import type { HistoryRow } from './historyRow';

/**
 * Makes the item of a commit in a history.
 * @param row - What it says.
 * @param openCommand - The command that a press runs, with the row's view and commit.
 */
export function historyItem(
  { commit, id, view }: Extract<HistoryNode, { kind: 'change' }>,
  row: HistoryRow,
  openCommand: string,
): vscode.TreeItem {
  const { age, color, detail, icon, label, pullUrl, spoken, tooltip } = row;
  // VS Code cuts a row at its end, so only what is first is always seen.
  const item = new vscode.TreeItem(`${age}  ${label}`);
  if (id !== undefined) {
    item.id = id;
  }
  item.iconPath = new vscode.ThemeIcon(
    icon,
    color === undefined ? undefined : new vscode.ThemeColor(color),
  );
  item.description = detail;
  item.tooltip = tooltip;
  item.accessibilityInformation = { label: spoken };
  item.contextValue =
    pullUrl === undefined ? ROW_CONTEXT.change : ROW_CONTEXT.withPull;
  item.command = {
    title: label,
    command: openCommand,
    arguments: [{ view, commit }],
  };
  return item;
}
