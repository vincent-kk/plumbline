import * as vscode from 'vscode';
import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { REVISION_KIND } from '../../constants/revisionKinds';
import { comparedUri } from '../documents/comparedUri';
import type { ChangedFile } from '../../types/changedFile';

/** The two commits that are compared. */
export interface Span {
  /** Missing when nothing was before `head`; no file has a left side then. */
  readonly base?: Sha;
  readonly head: Sha;
}

/** The documents of a changed file, and the file they belong to. */
export interface ChangeSides {
  readonly file: vscode.Uri;
  /** Missing when the file was not there before. */
  readonly left?: vscode.Uri;
  /** Missing when the file is not there after. */
  readonly right?: vscode.Uri;
}

/** Names the read-only documents of a changed file. */
export function changeSides(
  wt: RepoWorktree,
  { base, head }: Span,
  { status, path, oldPath = path, oldId, newId }: ChangedFile,
): ChangeSides {
  const { gitDir, root } = wt;
  const at = (commit: string, of: string, content: Sha) =>
    comparedUri(
      wt,
      {
        kind: REVISION_KIND.file,
        gitDir,
        commit,
        path: Buffer.from(of).toString('hex'),
        content,
      },
      of,
    );
  return {
    file: vscode.Uri.joinPath(vscode.Uri.file(root), path),
    ...(status !== 'added' &&
      base !== undefined && { left: at(base, oldPath, oldId) }),
    ...(status !== 'deleted' && { right: at(head, path, newId) }),
  };
}
