import * as vscode from 'vscode';
import { cleanText } from '@plumbline/core/tools/safe-text';
import { hasText } from '#vscode/tools/revisions';
import { UNCOUNTED } from '#vscode/tools/commit-facts';
import { SIDE_BAR } from '../../constants/presentation';
import type { FileNode } from '../../types/filesModel';
import { changeText } from './changeText';
import { markedFile } from './markedFile';

/**
 * Makes the row of a folder or a file.
 * @param told.isMarked - Whether the kind of the change is known.
 * @param told.areLinesLeftOut - Whether the numbers of lines are still to come.
 * @param open - The command of a file's row, and the commit it names beside the path.
 */
export function fileItem(
  node: FileNode,
  {
    areLinesLeftOut,
    isMarked,
  }: {
    readonly isMarked: boolean;
    readonly areLinesLeftOut: boolean;
  },
  open: { readonly id: string; readonly commit: string },
): vscode.TreeItem {
  if ('children' in node) {
    const { Expanded } = vscode.TreeItemCollapsibleState;
    const folder = new vscode.TreeItem(node.name, Expanded);
    folder.iconPath = vscode.ThemeIcon.Folder;
    return folder;
  }
  const { file, name } = node;
  const { oldPath, path, status } = file;
  const { from } = SIDE_BAR.changedFiles;
  const before = oldPath === undefined ? '' : ` ${from} ${cleanText(oldPath)}`;
  const item = new vscode.TreeItem(name);
  item.iconPath = vscode.ThemeIcon.File;
  item.resourceUri = markedFile(path, isMarked ? status : undefined);
  item.description = [node.folder, isMarked ? changeText(file) : '']
    .filter(Boolean)
    .join(' · ');
  item.tooltip = [
    `${cleanText(path)}${before}`,
    ...(file.isUncounted && !areLinesLeftOut ? [UNCOUNTED] : []),
  ].join('\n');
  if (hasText(file)) {
    const command = open.id;
    const argument = { commit: open.commit, path };
    item.command = { title: name, command, arguments: [argument] };
  }
  return item;
}
