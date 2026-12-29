import type * as vscode from 'vscode';
import { OBJECT_ID, type Sha } from '@plumbline/core/tools/git';
import { cutName, type PageRange, readCutName } from '#vscode/tools/revisions';
import { CUT_COMMIT_SCHEME } from '../../constants/cutCommitScheme';

/** A commit of which only some files are open. */
export interface CutCommit {
  /** The top folder of a worktree that knows the commit. */
  readonly root: string;
  readonly commit: Sha;
  /** Which of its files are open. */
  readonly page: PageRange;
}

/** Names a comparison that lacks files of a commit. */
export const cutCommitUri = ({ commit, page, root }: CutCommit): vscode.Uri =>
  cutName(CUT_COMMIT_SCHEME, { root, commit }, page);

/**
 * Reads such a name, refusing anything this module did not write: it reaches git as a folder and a commit id.
 * @param asked - What VS Code gives with a press of a button of a tab.
 * @returns `undefined` for another address, and for a wrong commit, folder or page.
 */
export function readCutCommit(asked: unknown): CutCommit | undefined {
  const cut = readCutName(CUT_COMMIT_SCHEME, asked);
  const { commit, root } = { ...cut?.told };
  if (
    cut === undefined ||
    typeof root !== 'string' ||
    root === '' ||
    root.includes('\0') ||
    typeof commit !== 'string' ||
    !OBJECT_ID.test(commit)
  ) {
    return undefined;
  }
  return { root, commit, page: cut.page };
}
