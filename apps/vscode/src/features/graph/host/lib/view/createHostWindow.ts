import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { searchPathOnly, systemKind } from '@plumbline/core/tools/platform';
import { FILE_SCHEME } from '@plumbline/core/tools/repo';
import { VIEW_TEXT } from '../../constants/view';
import type { HostWindow } from '../../types/hostDeps';
import { showNote, type NoteLog } from './showNote';

/** Follows the links on the way to a file, which itself can be gone. */
const realPathOf = async (file: string): Promise<string> => {
  const folder = path.dirname(file);
  return folder === file
    ? file
    : fs.promises
        .realpath(file)
        .catch(async () =>
          path.join(await realPathOf(folder), path.basename(file)),
        );
};

/**
 * Has VS Code do what only a window can.
 * @param reveal - Brings the page into sight.
 * @param log - Keeps what notes have no room for, as the words of git.
 */
export const createHostWindow = (
  reveal: () => void,
  log: NoteLog,
): HostWindow => ({
  reveal,
  notify: (note) => showNote(note, log),
  kind: systemKind(),
  shell: () => vscode.env.shell,
  unsavedFiles: () =>
    Promise.all(
      vscode.workspace.textDocuments
        .filter(({ isDirty, uri }) => isDirty && uri.scheme === FILE_SCHEME)
        .map(({ uri }) => realPathOf(uri.fsPath)),
    ),
  openTerminal: (folder, command) => {
    const { terminal: name } = VIEW_TEXT;
    const env = searchPathOnly(vscode.env.shell, systemKind());
    const terminal = vscode.window.createTerminal({ cwd: folder, env, name });
    terminal.show();
    // Without a line feed: the user reads it and starts it.
    terminal.sendText(command, false);
  },
});
