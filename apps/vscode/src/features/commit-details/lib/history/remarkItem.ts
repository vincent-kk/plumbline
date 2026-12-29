import * as vscode from 'vscode';
import type { HistoryNode } from '../../types/history';

/** Makes the item of a row that is no commit. */
export function remarkItem({
  argument,
  command,
  icon,
  id,
  text,
  tooltip,
}: Extract<HistoryNode, { kind: 'remark' }>): vscode.TreeItem {
  const item = new vscode.TreeItem(text);
  if (id !== undefined) {
    item.id = id;
  }
  if (tooltip !== undefined) {
    item.tooltip = tooltip;
  }
  item.iconPath = new vscode.ThemeIcon(icon);
  item.command =
    command === undefined
      ? undefined
      : { title: text, command, ...(argument && { arguments: [argument] }) };
  return item;
}
