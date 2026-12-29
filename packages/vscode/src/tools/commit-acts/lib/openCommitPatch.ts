import * as vscode from 'vscode';
import type { Sha } from '@plumbline/core/tools/git';
import {
  permitFetch,
  REVISION_KIND,
  revisionUri,
} from '#vscode/tools/revisions';
import { shortId } from '#vscode/tools/commit-facts';

/** The extension of a commit document's name, which gives it patch highlighting. */
const PATCH_EXTENSION = '.patch';

/**
 * Opens a commit's header, stat and patch as a read-only revision document (card
 * `len-20`).
 * @param gitDir - The git folder of the worktree that knows the commit.
 */
export async function openCommitPatch(
  gitDir: string,
  commit: Sha,
): Promise<void> {
  const uri = revisionUri(
    { kind: REVISION_KIND.commit, gitDir, commit },
    `${shortId(commit)}${PATCH_EXTENSION}`,
  );
  permitFetch(uri);
  await vscode.window.showTextDocument(
    await vscode.workspace.openTextDocument(uri),
    {
      preview: true,
    },
  );
}
