import * as vscode from 'vscode';
import type { PageRange } from '#vscode/tools/revisions/types/filePage';

/** Where the open files are among all, as the manifest reads it from the end of the name's path. */
const positionOf = ({ start, end, total }: PageRange) =>
  start === 0 ? 'first' : end === total ? 'last' : 'middle';

/**
 * Names a comparison that lacks files, so that the others are found by the name alone, also when VS Code brought the tab
 * back with its window. No two are alike, since VS Code shows for a known name the files that it had then.
 * @param scheme - That of the feature, by which its buttons are shown.
 * @param told - What the feature finds the files by.
 * @param page - Which of them are open. The path ends with `.first`, `.middle` or `.last` by it, so that a button is shown only where
 *   there are files on its side.
 */
export const cutName = (
  scheme: string,
  told: object,
  page: PageRange,
): vscode.Uri => {
  const { start, end, total } = page;
  return vscode.Uri.from({
    ...{ scheme, path: `${crypto.randomUUID()}.${positionOf(page)}` },
    query: JSON.stringify({ ...told, page: { start, end, total } }),
  });
};
