import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { FILE_SCHEME } from '@plumbline/core/tools/repo';

/** What git finds a repository by: a folder, or a file in a worktree and a submodule. */
const GIT = '.git';

const isIn = async (folder: string): Promise<boolean> => {
  const isHere = await fs.access(path.join(folder, GIT)).then(
    () => true,
    () => false,
  );
  const above = path.dirname(folder);
  return isHere || (above !== folder && isIn(above));
};

/**
 * Tells whether a folder of the window is in a repository. It only looks at the disk, since no git may start before a
 * file is shown (card `sh-10`); a repository below a folder is known once a file of it is opened.
 */
export async function hasRepository(): Promise<boolean> {
  const folders = (vscode.workspace.workspaceFolders ?? []).filter(
    ({ uri }) => uri.scheme === FILE_SCHEME,
  );
  const all = await Promise.all(folders.map(({ uri }) => isIn(uri.fsPath)));
  return all.includes(true);
}
