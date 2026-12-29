import * as vscode from 'vscode';
import type { LineEdit } from '@plumbline/core/tools/blame-engine';
import {
  COMMIT_ACTS,
  COMMIT_TEXT,
  type CommitReader,
} from '#vscode/tools/commit-facts';
import type { Blamed, CursorLine } from '#vscode/features/blame';
import type { HistoryActs } from '../types/historyActs';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { SIDE_BAR_POLICY } from '../constants/policy';
import { SIDE_BAR } from '../constants/presentation';
import { SIDE_BAR_VIEW } from '../constants/views';
import type { SideBarSnapshot } from '../types/sideBarSnapshot';
import type { SideBarDependencies } from '../types/sideBarDependencies';
import {
  createChangedFiles,
  type ChangedFiles,
} from './files/createChangedFiles';
import { createAskedFunction } from './history/createAskedFunction';
import { functionSource } from './history/functionSource';
import { createHistoryActs } from './history/createHistoryActs';
import { createHistoryView } from './history/createHistoryView';
import { fileSource } from './history/fileSource';
import { readFunctionLink } from './history/readFunctionLink';
import { lineSource } from './history/lineSource';
import { createFileReads } from './reads/createFileReads';
import { createKeptWatch } from './selection/createKeptWatch';
import { createSelection } from './selection/createSelection';
import { isFileCovered } from './selection/isFileCovered';
import { subjectAt } from './selection/subjectAt';
import { createCommitView } from './view/createCommitView';

/** The views beside the editor that tell about the cursor line (card `len-16`). */
export interface SideBar extends vscode.Disposable {
  /** Call it after anything they show may have changed; calls in a row join. */
  update(): void;
  /** Forgets what was read of a worktree, whose repository may answer otherwise now. */
  forget(wt: RepoWorktree): void;
  /** Draws the changed files again, as a tree or as a list. */
  filesViewChanged(): void;
  /** Tells that the settings about hosts are others now. */
  hostsChanged(): void;
  /** Keeps `Commit Details` at its commit while the cursor moves, or lets it follow again. */
  pin(isPinned: boolean): void;
  /**
   * Shows who changed a function and when in `Line History`, until the cursor leaves the function.
   * @param asked - A `FunctionLink`; anything else does nothing.
   */
  showFunction(asked: unknown): Promise<void>;
  /** Tells of a change of a document, before `update`. */
  edited(uri: string, edits: readonly LineEdit[]): void;
  /** Opens the file that a row of `Changed Files` names. */
  openFile(asked: unknown): Promise<void>;
  /** Opens every file of the commit that `Changed Files` lists. */
  readonly openAllFiles: ChangedFiles['openAll'];
  /** What the rows of the histories do. */
  readonly history: HistoryActs;
  shown(): SideBarSnapshot;
}

/**
 * Creates the views. They read only while they are visible.
 * @param blamed - What is known of the cursor's line and of the open documents.
 * @param reads - What is read of a commit, which the hover shares.
 */
export function createSideBar(
  deps: SideBarDependencies,
  blamed: Blamed,
  reads: CommitReader,
): SideBar {
  const files = createFileReads(deps, () => changedFiles.isVisible());
  const selection = createSelection();
  const asked = createAskedFunction();
  /** Counts the histories of functions, by which each is read anew. */
  let round = 0;
  const watchKept = createKeptWatch(deps);
  const drawCommit = () => {
    watchKept(selection.kept());
    commitView.draw();
    void changedFiles.draw();
  };
  /** Where the history of the function comes from that is asked for; nothing once it is left. */
  const askedSource = (at: CursorLine | undefined) => {
    const { activeTab } = vscode.window.tabGroups.activeTabGroup;
    if (at === undefined && activeTab === undefined && !selection.isPinned()) {
      asked.forget();
    }
    const link = asked.current(at, selection.isPinned());
    const known = link && blamed.documentOf(link.uri);
    // This runs at every move of the cursor, and thousands of documents can be open.
    const document =
      known &&
      vscode.workspace.textDocuments.find(
        ({ uri }) => uri.toString() === link?.uri,
      );
    if (link === undefined || known === undefined || document === undefined) {
      asked.forget();
      return undefined;
    }
    const now = () => asked.current(undefined, true) ?? link;
    return functionSource(deps, known, document, now, round, blamed);
  };
  /**
   * Follows the cursor. While a comparison covers the file of the commit in sight, the commit and
   * the rows of the histories stay; a history that waits has none, and follows all the same.
   */
  const follow = () => {
    const isKept = isFileCovered() && selection.current().kind === 'commit';
    const cursor = blamed.cursor();
    const subject = subjectAt(cursor);
    if (!isKept) {
      const place = cursor && `${cursor.uri}#${cursor.line}`;
      selection.follow(subject, place ?? '');
    }
    const ofFunction = askedSource(cursor);
    const sources = [
      [fileHistory, fileSource(deps, cursor, blamed)],
      [lineHistory, ofFunction ?? lineSource(deps, cursor?.origin, subject)],
    ] as const;
    for (const [history, source] of sources) {
      if (isKept && source !== ofFunction && !history.isWaiting()) {
        history.draw();
      } else {
        history.follow(source);
      }
    }
  };
  const commitView = createCommitView(deps, reads, files, selection, () => {
    follow();
    drawCommit();
  });
  const changedFiles = createChangedFiles(
    deps,
    files,
    selection,
    commitView.isVisible,
  );
  const { actions } = COMMIT_ACTS;
  const texts = SIDE_BAR.history;
  const fileHistory = createHistoryView(deps, {
    id: SIDE_BAR_VIEW.fileHistory,
    cut: COMMIT_TEXT.historyCut,
    none: texts.fileNone,
    failed: {
      kind: 'remark',
      ...actions.fileHistory,
      command: deps.actionCommands.fileHistory,
    },
  });
  const lineHistory = createHistoryView(deps, {
    id: SIDE_BAR_VIEW.lineHistory,
    cut: texts.lineCut,
    none: texts.lineNone,
    failed: { kind: 'remark', icon: 'warning', text: texts.lineUnread },
  });
  let timer: NodeJS.Timeout | undefined;
  const refresh = () => {
    timer = undefined;
    follow();
    drawCommit();
  };
  const update = () => {
    timer ??= setTimeout(refresh, SIDE_BAR_POLICY.refreshMs);
  };
  const listening = deps.pullRequests.onChange(update);
  return {
    update,
    forget: (wt) => {
      files.forget(wt);
      commitView.forget(wt);
      changedFiles.forget(wt);
      fileHistory.forget(wt);
      lineHistory.forget(wt);
    },
    filesViewChanged: changedFiles.viewChanged,
    hostsChanged: commitView.hostsChanged,
    pin: (isPinned) => {
      if (!isPinned) {
        // What the cursor is about may have changed since it was last looked at.
        selection.unpin();
        follow();
      }
      commitView.pin(isPinned);
      drawCommit();
    },
    history: createHistoryActs(deps, [fileHistory, lineHistory], (subject) => {
      selection.choose(subject);
      drawCommit();
    }),
    showFunction: async (args) => {
      const link = readFunctionLink(args);
      if (link === undefined) {
        return;
      }
      round += 1;
      asked.ask(link, blamed.cursor());
      // It opens the side bar and the view, and leaves the focus where it is.
      await vscode.commands.executeCommand(
        `${SIDE_BAR_VIEW.lineHistory}.focus`,
        { preserveFocus: true },
      );
      follow();
      drawCommit();
    },
    edited: asked.edited,
    openFile: changedFiles.open,
    openAllFiles: changedFiles.openAll,
    shown: () => ({
      commitDetails: commitView.shown(),
      changedFiles: changedFiles.shown(),
      lineHistory: lineHistory.shown(),
      fileHistory: fileHistory.shown(),
    }),
    dispose: () => {
      clearTimeout(timer);
      [
        ...[listening, commitView, changedFiles, files],
        ...[lineHistory, fileHistory],
      ].forEach((one) => one.dispose());
    },
  };
}
