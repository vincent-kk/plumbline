import type * as vscode from 'vscode';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { REVISION_KIND } from '../../constants/revisionKinds';
import { comparedUri } from './comparedUri';

/** Names a document without a text, for the side of a comparison of two that has no file. */
export const emptyDocument = (
  wt: Pick<RepoWorktree, 'root'>,
  path: string,
): vscode.Uri => comparedUri(wt, { kind: REVISION_KIND.empty }, path);
