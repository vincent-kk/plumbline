import type * as vscode from 'vscode';
import { createBlame } from '#vscode/features/blame';
import { createCodeLenses } from '#vscode/features/code-lens';
import {
  createCommitPieces,
  createSideBar,
} from '#vscode/features/commit-details';
import { openOtherFiles } from '#vscode/tools/commit-acts';
import { createCommitReads, createYouReader } from '#vscode/tools/commit-facts';
import { createRevisionProvider } from '#vscode/tools/revisions';
import type { LensControls } from '../../types/lensControls';
import type { LensDependencies } from '../../types/lensDependencies';

/**
 * Creates the blame, the code lenses and `Commit Details`, and tells the latter two what changes in the first. They share one reading of
 * commits, so that git is asked once.
 * @returns A disposable for the subscriptions, and the extension's controls.
 */
export function createLenses(
  given: LensDependencies,
): vscode.Disposable & LensControls {
  const commits = createYouReader(given.commits, given.readUser);
  const deps: LensDependencies = { ...given, commits };
  const commitReads = createCommitReads(deps);
  const blame = createBlame({
    ...deps,
    commitReads,
    ownCommits: commits.ownCommits,
    userName: commits.userName,
    commitsBeside: (uri, lines) => codeLenses.commitsOf(uri, lines),
  });
  const codeLenses = createCodeLenses(deps, blame, blame.watchPulls);
  // Its histories are lists, which have the names alone; what it tells of one commit comes from the reads.
  const sideBar = createSideBar(
    { ...deps, commits: given.commits },
    ...([blame, commitReads] as const),
  );
  const commitPieces = createCommitPieces(deps);
  const revisions = createRevisionProvider(deps);
  const listening = blame.onChange((change) => {
    switch (change.kind) {
      case 'document':
        codeLenses.refresh(change.uri);
        sideBar.update();
        return;
      case 'cursor':
        sideBar.update();
        return;
      case 'edit':
        sideBar.edited(change.uri, change.edits);
        return;
      case 'repository':
        // The reads go first: what follows asks for them anew.
        commitReads.forget(change.worktree);
        sideBar.forget(change.worktree);
        commitPieces.forget(change.worktree);
        return;
      case 'closed':
        codeLenses.close(change.uri);
    }
  });
  return {
    ...blame,
    dispose: () =>
      [
        ...[blame, listening, codeLenses, sideBar, commitPieces, commitReads],
        revisions,
      ].forEach((one) => one.dispose()),
    redraw: () => {
      codeLenses.refresh();
      sideBar.update();
      blame.redraw();
    },
    pinCommitDetails: sideBar.pin,
    openChangedFile: sideBar.openFile,
    openChangedFiles: sideBar.openAllFiles,
    openOtherFilesOfCommit: (way, asked, beforeOpening) =>
      openOtherFiles(deps, way, asked, beforeOpening),
    history: sideBar.history,
    filesViewChanged: sideBar.filesViewChanged,
    hostsChanged: () => {
      sideBar.hostsChanged();
      commitPieces.hostsChanged();
    },
    commitPieces,
    showFunctionHistory: sideBar.showFunction,
    snapshot: () => {
      const { documents, ...counters } = blame.snapshot();
      return {
        ...counters,
        documents: documents.map((one) => ({
          ...one,
          codeLens: codeLenses.timingOf(one.uri),
        })),
        sideBar: sideBar.shown(),
      };
    },
  };
}
