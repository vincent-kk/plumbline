import * as vscode from 'vscode';
import type { CommitReader } from '#vscode/tools/commit-facts';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { SIDE_BAR } from '../../constants/presentation';
import { PIN_STATE, PINNED_KEY, SIDE_BAR_VIEW } from '../../constants/views';
import type { DetailsModel } from '../../types/detailsModel';
import type { CommitSubject, Subject } from '../../types/subject';
import type { SideBarDependencies } from '../../types/sideBarDependencies';
import { standInModel } from '../model/standInModel';
import { detailsPage } from '../page/detailsPage';
import type { FileReads } from '../reads/createFileReads';
import { createRemotePages } from '../reads/createRemotePages';
import { followCommit, type FollowedCommit } from '../reads/followCommit';
import type { ReadFacts } from '../reads/startFactReads';
import type { Selection } from '../selection/createSelection';
import { isSameCommit } from '../selection/isSameCommit';
import { createStaleClock } from '../createStaleClock';
import { createViewProgress } from '../createViewProgress';
import { createCommitPage } from './createCommitPage';
import { runAct } from './runAct';

/** The view that tells of one commit. */
export interface CommitView extends vscode.Disposable {
  /** Draws what is selected now, once it is known and while the view is visible. */
  draw(): void;
  /** Reads the commit of a worktree again, whose repository may answer otherwise now. */
  forget(wt: RepoWorktree): void;
  /** Reads again which repositories the remotes name, as after a change of the settings about hosts. */
  hostsChanged(): void;
  /** Keeps the commit on the screen, if there is one, or follows the cursor again. */
  pin(isPinned: boolean): void;
  isVisible(): boolean;
  /** What it showed last. */
  shown(): DetailsModel;
}

/** The commit that is drawn or will be, with what is read of it. */
interface Current {
  readonly subject: CommitSubject;
  readonly followed: FollowedCommit;
}

/**
 * Creates `Commit Details`.
 * @param reads - What the hover reads of a commit, which both share.
 * @param selection - Which commit it shows.
 * @param onVisibility - Called when it comes into sight or leaves it, to draw what depends on it.
 */
export function createCommitView(
  deps: SideBarDependencies,
  reads: CommitReader,
  files: FileReads,
  selection: Selection,
  onVisibility: () => void,
): CommitView {
  const progress = createViewProgress(SIDE_BAR_VIEW.commitDetails);
  let last: { subject: Subject; model: DetailsModel; facts: ReadFacts } = {
    subject: { kind: 'none' },
    model: { kind: 'empty' },
    facts: {},
  };
  let current: Current | undefined;
  const remotes = createRemotePages(deps);
  const clock = createStaleClock(() => {
    if (current !== undefined) {
      drawCurrent(current);
    }
  });
  const view = createCommitPage(
    deps.webviewFolder,
    (act) => void runAct(deps, last, act),
    onVisibility,
  );
  const isOnScreen = (subject: Subject) =>
    last.model.kind === 'commit' && isSameCommit(last.subject, subject);
  const show = (subject: Subject, model: DetailsModel, facts = {}) => {
    last = { subject, model, facts };
    if (model.kind === 'waiting') {
      progress.show();
    } else {
      clock.stop();
      progress.stop();
    }
    const isCommit = model.kind === 'commit';
    const isPinned = selection.isPinned();
    void vscode.commands.executeCommand(
      'setContext',
      PINNED_KEY,
      isPinned ? PIN_STATE.pinned : isCommit ? PIN_STATE.free : undefined,
    );
    view.describe(isPinned ? SIDE_BAR.pinned : undefined);
    view.show(isCommit ? model.key : model.kind, detailsPage(model));
  };
  const drawCurrent = ({ followed, subject }: Current) => {
    const model = followed.model(subject);
    const facts = followed.facts();
    const isEnough =
      facts.told !== undefined || clock.isOverdue() || isOnScreen(subject);
    if (model === 'failed') {
      show(subject, { kind: 'note', ...SIDE_BAR.unreadable });
    } else if (model !== undefined && isEnough) {
      show(subject, model, facts);
    } else if (model === undefined && clock.isOverdue()) {
      show(subject, { kind: 'waiting' });
    }
  };
  const leave = () => {
    if (current !== undefined) {
      current.followed.end();
      current = undefined;
      // `Changed Files` starts it again where it alone still wants it.
      files.end();
    }
  };
  const begin = (subject: CommitSubject) => {
    leave();
    const known = isSameCommit(last.subject, subject) ? last.facts : {};
    const readers = { deps, reads, files, remotes };
    const followed = followCommit(readers, subject, known, () => {
      if (current !== undefined) {
        drawCurrent(current);
      }
    });
    current = { subject, followed };
    if (!isOnScreen(subject)) {
      clock.start();
    }
    drawCurrent(current);
  };
  const draw = () => {
    const subject = selection.current();
    if (!view.isVisible()) {
      leave();
      clock.stop();
      progress.stop();
    } else if (subject.kind !== 'commit') {
      leave();
      show(subject, standInModel(subject));
    } else if (
      current !== undefined &&
      isSameCommit(current.subject, subject)
    ) {
      current = { ...current, subject };
      drawCurrent(current);
    } else {
      begin(subject);
    }
  };
  return {
    draw,
    isVisible: view.isVisible,
    forget: (wt) => {
      remotes.forget(wt);
      if (current?.subject.worktree.gitDir === wt.gitDir) {
        leave();
        draw();
      }
    },
    hostsChanged: () => {
      remotes.clear();
      current?.followed.hostsChanged();
      draw();
    },
    pin: (isPinned) => {
      const { model, subject } = last;
      if (!isPinned) {
        selection.unpin();
      } else if (model.kind === 'commit' && subject.kind === 'commit') {
        selection.pin(subject);
      }
      draw();
    },
    shown: () => last.model,
    dispose: () => {
      leave();
      clock.stop();
      progress.stop();
      view.dispose();
    },
  };
}
