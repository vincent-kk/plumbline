import * as fs from 'node:fs/promises';
import * as vscode from 'vscode';
import type { FoundWorktrees } from '#vscode/features/graph';
import {
  FILE_SCHEME,
  type RepoLocator,
  type RepoWorktree,
} from '@plumbline/core/tools/repo';
import { folderProbes } from '../repositories/folderProbes';

/** One that was deleted since is still known to the locator. */
const exists = (folder: string) =>
  fs.access(folder).then(
    () => true,
    () => false,
  );

/**
 * Creates what lists the worktrees of the window: that of the file in front first, then those of the workspace
 * folders, then every other one that a file was opened of, while they are on the disk.
 */
export function createRepositories(
  locator: Pick<RepoLocator, 'locate' | 'onKnown'>,
): vscode.Disposable & {
  list(): Promise<readonly RepoWorktree[]>;
  /** Gives the same with the first reason why git could not tell of one, which may be missing then. */
  search(): Promise<FoundWorktrees>;
} {
  const known = new Map<string, RepoWorktree>();
  /** The file that was in front last. */
  let file: string | undefined;
  const look = (editor: vscode.TextEditor | undefined) => {
    const uri = editor?.document.uri;
    file = uri?.scheme === FILE_SCHEME ? uri.fsPath : file;
  };
  look(vscode.window.activeTextEditor);
  const listening = [
    locator.onKnown((wt) => known.set(wt.gitDir, wt)),
    vscode.window.onDidChangeActiveTextEditor(look),
  ];
  const search = async (): Promise<FoundWorktrees> => {
    const files = [...(file === undefined ? [] : [file]), ...folderProbes()];
    const located = await Promise.all(files.map((one) => locator.locate(one)));
    const first = located.flatMap((one) =>
      one.ok && one.value ? [one.value.worktree] : [],
    );
    const all = [...first, ...known.values()];
    const each = [...new Map(all.map((wt) => [wt.gitDir, wt])).values()];
    const isThere = await Promise.all(each.map(({ gitDir }) => exists(gitDir)));
    const failed = located.find((one) => !one.ok);
    return {
      worktrees: each.filter((_, at) => isThere[at]),
      ...(failed && { error: failed.error.kind }),
    };
  };
  return {
    search,
    list: async () => (await search()).worktrees,
    dispose: () => listening.forEach((one) => one.dispose()),
  };
}
