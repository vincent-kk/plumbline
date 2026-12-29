import * as vscode from 'vscode';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { encodeRevisionQuery, type RevisionQuery } from './revisionQuery';
import { REVISION_SCHEME } from './revisionUri';

/**
 * The URI of one side of a comparison. Its path is the whole one that the file has on the disk, by which VS Code finds the
 * folder of the workspace, and without the commit: two sides with unlike paths are a renamed file to VS Code.
 * @param path - A git path.
 */
export const comparedUri = (
  { root }: Pick<RepoWorktree, 'root'>,
  query: RevisionQuery,
  path: string,
): vscode.Uri =>
  vscode.Uri.from({
    scheme: REVISION_SCHEME,
    path: vscode.Uri.joinPath(vscode.Uri.file(root), path).path,
    query: encodeRevisionQuery(query),
  });
