import * as vscode from 'vscode';
import type { CommitFile } from '@plumbline/core/tools/blame-engine/history';
import { FILE_KIND } from '#vscode/tools/commit-facts';
import { MARKED_SCHEME } from './fileMarks';

/**
 * Makes the address of a file's row, by which VS Code chooses the icon and `fileMarks` the letter and the color.
 * @param status - Missing when the kind of the change is not known; the row has no letter then.
 */
export const markedFile = (
  path: string,
  status?: CommitFile['status'],
): vscode.Uri =>
  vscode.Uri.from({
    scheme: MARKED_SCHEME,
    path: `/${path}`,
    query: status === undefined ? '' : FILE_KIND[status],
  });
