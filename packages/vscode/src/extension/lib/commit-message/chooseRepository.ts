import * as path from 'node:path';
import * as vscode from 'vscode';
import { MESSAGE_TEXT } from '../../constants/commitMessage';
import type { GitApi, GitRepository } from '../../types/gitExtension';

/** Reads the folder of the repository whose button was pressed; VS Code gives its `SourceControl`. */
const rootOf = (from: unknown) => {
  const { rootUri } = (from ?? {}) as { rootUri?: { fsPath?: unknown } };
  return rootUri?.fsPath;
};

/**
 * Finds the repository to write a message for: that of the button, the only one, or the one that the user chooses.
 * @param from - What VS Code gave to the command; nothing from the command palette.
 * @returns It, or nothing when the user chose none.
 */
export async function chooseRepository(
  { repositories }: GitApi,
  from: unknown,
): Promise<GitRepository | undefined> {
  const root = rootOf(from);
  const pressed = repositories.find(({ rootUri }) => rootUri.fsPath === root);
  if (pressed !== undefined || repositories.length < 2) {
    return pressed ?? repositories[0];
  }
  const items = repositories.map((repository) => ({
    label: path.basename(repository.rootUri.fsPath),
    description: path.dirname(repository.rootUri.fsPath),
    repository,
  }));
  const chosen = await vscode.window.showQuickPick(items, {
    placeHolder: MESSAGE_TEXT.chooseRepository,
  });
  return chosen?.repository;
}
