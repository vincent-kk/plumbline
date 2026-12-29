import * as vscode from 'vscode';
import { FILE_KINDS } from '#vscode/tools/commit-facts';

/** The scheme of the rows' addresses, which nothing else has and nothing opens. */
export const MARKED_SCHEME = 'plumbline-changed-file';

/** Puts git's letter and color for its change on each file of `Changed Files`. */
export const fileMarks = (): vscode.Disposable =>
  vscode.window.registerFileDecorationProvider({
    provideFileDecoration: ({ scheme, query }) => {
      const kind = Object.entries(FILE_KINDS).find(
        ([letter]) => letter === query,
      );
      if (scheme !== MARKED_SCHEME || kind === undefined) {
        return undefined;
      }
      const [letter, { color, word }] = kind;
      return new vscode.FileDecoration(
        letter,
        word,
        new vscode.ThemeColor(color),
      );
    },
  });
