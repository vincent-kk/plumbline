import * as vscode from 'vscode';
import { REVISION_KIND, revisionUri } from '#vscode/tools/revisions';

/** The address that VS Code's git extension gives a file at a `ref`; the path of the address counts for nothing. */
export const gitUri = (fsPath: string, ref: unknown): vscode.Uri =>
  vscode.Uri.from({
    scheme: 'git',
    path: `${fsPath}.git`,
    query: JSON.stringify({ path: fsPath, ref }),
  });

/** The address of a file at a commit, as our own comparisons have it. */
export const revisionOf = (
  gitDir: string,
  commit: string,
  name: string,
): vscode.Uri =>
  revisionUri(
    {
      ...{ kind: REVISION_KIND.file, gitDir, commit },
      path: Buffer.from(name).toString('hex'),
    },
    name,
  );
