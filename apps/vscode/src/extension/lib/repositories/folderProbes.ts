import * as vscode from 'vscode';
import { FILE_SCHEME } from '@plumbline/core/tools/repo';
import { probeIn } from './probeIn';

/** Gives one such file for each folder of the window that is on the disk. */
export const folderProbes = (): readonly string[] =>
  (vscode.workspace.workspaceFolders ?? [])
    .filter(({ uri }) => uri.scheme === FILE_SCHEME)
    .map(({ uri }) => probeIn(uri.fsPath));
