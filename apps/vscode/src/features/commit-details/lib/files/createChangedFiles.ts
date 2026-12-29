import { fileTree } from '#vscode/tools/page-kit';
import * as vscode from 'vscode';
import { openCommit } from '#vscode/tools/commit-acts';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { SIDE_BAR } from '../../constants/presentation';
import { HAS_COMMIT_KEY, SIDE_BAR_VIEW } from '../../constants/views';
import type { FileNode, FilesModel } from '../../types/filesModel';
import type { Subject } from '../../types/subject';
import type { SideBarDependencies } from '../../types/sideBarDependencies';
import { createStaleClock } from '../createStaleClock';
import { createViewProgress } from '../createViewProgress';
import { withoutCommit } from '../model/withoutCommit';
import type { FileReads } from '../reads/createFileReads';
import type { Selection } from '../selection/createSelection';
import { isSameCommit } from '../selection/isSameCommit';
import { fileItem } from './fileItem';
import { fileMarks } from './fileMarks';
import { filesNote } from './filesNote';
import { filesTitle } from './filesTitle';
import { openChangedFile } from './openChangedFile';

/** The list of the files that the shown commit changed. */
export interface ChangedFiles extends vscode.Disposable {
  /** Lists those of what is selected now, while somebody can see it. */
  draw(): Promise<void>;
  /** Reads the files again where the repository of a worktree changed. */
  forget(wt: RepoWorktree): void;
  /** Opens the file a row names. */
  open(asked: unknown): Promise<void>;
  /** Opens all of them, as Open Commit does. */
  openAll(beforeOpening?: (files: number) => Promise<void>): Promise<boolean>;
  /** Draws the same files again after `filesView` says something else. */
  viewChanged(): void;
  isVisible(): boolean;
  /** What it showed last. */
  shown(): FilesModel;
}

/**
 * Creates the list.
 * @param reads - The files of commits, which `Commit Details` counts. They have the numbers of lines while the list is visible.
 * @param isWanted - Whether the head must have the number though the list is folded.
 */
export function createChangedFiles(
  deps: SideBarDependencies,
  reads: FileReads,
  selection: Selection,
  isWanted: () => boolean,
): ChangedFiles {
  const changed = new vscode.EventEmitter<void>();
  const progress = createViewProgress(SIDE_BAR_VIEW.changedFiles);
  const marks = fileMarks();
  let last: FilesModel = { kind: 'note', text: SIDE_BAR.panel.empty };
  let nodes: readonly FileNode[] = [];
  let calls = 0;
  /** Whether the repository changed since the files in sight were read. */
  let isOutdated = false;
  /** Whether the files were read for their number alone, while the list was out of sight. */
  let areLinesLeftOut = false;
  const clock = createStaleClock(() => {
    if (isShown(selection.current())) {
      progress.show();
    } else {
      show({ kind: 'waiting' });
    }
  });
  const view = vscode.window.createTreeView<FileNode>(
    SIDE_BAR_VIEW.changedFiles,
    {
      showCollapseAll: true,
      treeDataProvider: {
        onDidChangeTreeData: changed.event,
        getTreeItem: (node) => {
          const files = last.kind === 'files' ? last : undefined;
          const isMarked = files?.listed.parentIsMissing !== true;
          return fileItem(
            node,
            { isMarked, areLinesLeftOut },
            {
              id: deps.openFileCommand,
              commit: files?.subject.commit ?? '',
            },
          );
        },
        getChildren: (node) => {
          const children = node && 'children' in node ? node.children : [];
          return [...(node === undefined ? nodes : children)];
        },
      },
    },
  );
  const arrange = () => {
    nodes =
      last.kind === 'files'
        ? fileTree(last.listed.files, deps.filesView())
        : [];
  };
  const show = (model: FilesModel) => {
    last = model;
    isOutdated = false;
    arrange();
    view.message = filesNote(model);
    // VS Code hides the description of a folded view, and this one is folded at first.
    view.title = filesTitle(model);
    void vscode.commands.executeCommand(
      'setContext',
      HAS_COMMIT_KEY,
      'subject' in model,
    );
    if (model.kind === 'waiting') {
      progress.show();
    } else {
      clock.stop();
      progress.stop();
    }
    changed.fire();
  };
  const isShown = (subject: Subject) =>
    'subject' in last && isSameCommit(last.subject, subject);
  const draw = async () => {
    const call = ++calls;
    if (!view.visible && !isWanted()) {
      clock.stop();
      progress.stop();
      reads.end();
      return;
    }
    const subject = selection.current();
    if (subject.kind !== 'commit') {
      reads.end();
      const model = withoutCommit(subject);
      if (filesNote(model) !== filesNote(last) || model.kind !== last.kind) {
        show(model);
      } else if (model.kind === 'waiting') {
        // The bar ended when the view went out of sight.
        progress.show();
      }
      clock.stop();
      return;
    }
    if ('subject' in last && isShown(subject)) {
      // Another line can have the same commit.
      last = { ...last, subject };
    }
    const lacksLines = areLinesLeftOut && view.visible;
    if (!isShown(subject) || lacksLines) {
      clock.start();
    } else {
      clock.stop();
      // It can be folded again before the lines came.
      progress.stop();
      if (last.kind === 'files' && !isOutdated) {
        return;
      }
    }
    const isForNumber = !view.visible;
    const listed = await reads.of(subject);
    if (call !== calls) {
      const isWanted = isForNumber && view.visible && !isShown(subject);
      if (listed && isWanted && isSameCommit(selection.current(), subject)) {
        // It came into sight meanwhile, and the read with the lines goes on. Their names are there before.
        areLinesLeftOut = true;
        show({ kind: 'files', subject, listed });
        clock.start();
      }
      return;
    }
    if (listed !== undefined) {
      areLinesLeftOut = isForNumber;
      show({ kind: 'files', subject, listed });
    } else if (!isShown(subject)) {
      show({ kind: 'unread', subject });
    } else {
      clock.stop();
      progress.stop();
    }
  };
  const watching = view.onDidChangeVisibility(() => void draw());
  return {
    draw,
    forget: ({ gitDir }) => {
      if ('subject' in last && last.subject.worktree.gitDir === gitDir) {
        isOutdated = true;
      }
      void draw();
    },
    open: (asked) => openChangedFile(last, asked),
    openAll: async (beforeOpening) => {
      if (!('subject' in last)) {
        return false;
      }
      await openCommit(deps, { ...last.subject, beforeOpening });
      return true;
    },
    viewChanged: () => {
      arrange();
      changed.fire();
    },
    isVisible: () => view.visible,
    shown: () => last,
    dispose: () => {
      calls += 1;
      clock.stop();
      progress.stop();
      [watching, view, marks, changed].forEach((one) => one.dispose());
    },
  };
}
