import * as vscode from 'vscode';
import { FILE_SCHEME } from '@plumbline/core/tools/repo';

/** Tells whether no file is in sight because another tab is, such as a comparison. */
export function isFileCovered(): boolean {
  const { tabGroups, visibleTextEditors } = vscode.window;
  return (
    tabGroups.activeTabGroup.activeTab !== undefined &&
    visibleTextEditors.every(
      ({ document }) => document.uri.scheme !== FILE_SCHEME,
    )
  );
}
