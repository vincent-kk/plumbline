import type * as vscode from 'vscode';
import { createCommitReads } from '#vscode/tools/commit-facts';
import { SIDE_BAR_POLICY } from '../../constants/policy';
import { SIDE_BAR } from '../../constants/presentation';
import type { ShownCommit } from '../../types/detailsModel';
import type { CommitPiece, CommitPieces } from '../../types/commitPieces';
import type { CommitSubject } from '../../types/subject';
import type { SideBarDependencies } from '../../types/sideBarDependencies';
import { detailsPage } from '../page/detailsPage';
import { createFileReads } from '../reads/createFileReads';
import { createRemotePages } from '../reads/createRemotePages';
import { followCommit, type FollowedCommit } from '../reads/followCommit';
import type { ReadFacts } from '../reads/startFactReads';
import { runAct } from './runAct';

/** Names the watch over the open commit to the tracer. */
const VIEW = 'plumbline.commitPiece';

/** The pieces, as the lenses hold them. */
export interface CommitPiecesHolder extends CommitPieces, vscode.Disposable {
  /** Reads again which repositories the remotes name, as after a change of the settings about hosts. */
  hostsChanged(): void;
}

/** The open commit. */
interface Opened {
  readonly subject: CommitSubject;
  followed: FollowedCommit;
  /** Tells of it again soon; calls in a row join. */
  tellSoon(): void;
  end(): void;
}

/** Creates them. */
export function createCommitPieces(
  deps: SideBarDependencies,
): CommitPiecesHolder {
  // Its own reads: whoever shows the pieces forgets them, and that would end those of the side bar.
  const reads = createCommitReads(deps);
  const files = createFileReads(deps);
  const remotes = createRemotePages(deps);
  const readers = { deps, reads, files, remotes };
  let opened: Opened | undefined;
  const open: CommitPieces['open'] = (worktree, commit, onPiece) => {
    opened?.end();
    const subject: CommitSubject = { kind: 'commit', worktree, commit };
    let timer: NodeJS.Timeout | undefined;
    let last: ShownCommit | undefined;
    let told: CommitPiece | undefined;
    const tell = () => {
      timer = undefined;
      const { followed } = mine;
      const model = followed.model(subject);
      const facts = followed.facts();
      if (model === undefined || (model !== 'failed' && !facts.told)) {
        return;
      }
      last = model === 'failed' ? undefined : model;
      const html = detailsPage(
        last === undefined
          ? { kind: 'note', ...SIDE_BAR.unreadable }
          : { ...last, isInGraph: true },
      );
      const piece = {
        ...{ html, areFilesRead: facts.areFilesRead === true },
        ...(facts.files && { files: facts.files }),
      };
      const isTold =
        told?.html === piece.html &&
        told.areFilesRead === piece.areFilesRead &&
        told.files === piece.files;
      if (!isTold) {
        told = piece;
        onPiece(piece);
      }
    };
    const mine: Opened = {
      subject,
      followed: followCommit(readers, subject, {}, tell),
      tellSoon: () => {
        timer ??= setTimeout(tell, SIDE_BAR_POLICY.refreshMs);
      },
      end: () => {
        clearTimeout(timer);
        mine.followed.end();
        listening.dispose();
        files.end();
        deps.pullRequests.unwatch(VIEW);
        opened = undefined;
      },
    };
    const listening = deps.pullRequests.onChange((wt) => {
      if (wt.gitDir === worktree.gitDir) {
        mine.tellSoon();
      }
    });
    deps.pullRequests.watch(VIEW, worktree, [commit], { showsAuthors: true });
    opened = mine;
    return {
      act: async (name, at) => {
        if (opened === mine && last !== undefined) {
          const asked = { kind: 'act', name, key: last.key } as const;
          const act = { ...asked, ...(at !== undefined && { at }) };
          await runAct(deps, { subject, model: last }, act);
        }
      },
      dispose: () => {
        if (opened === mine) {
          mine.end();
        }
      },
    };
  };
  return {
    open,
    forget: (wt) => {
      reads.forget(wt);
      files.forget(wt);
      remotes.forget(wt);
      if (opened?.subject.worktree.gitDir === wt.gitDir) {
        const { followed, subject, tellSoon } = opened;
        const known: ReadFacts = followed.facts();
        followed.end();
        opened.followed = followCommit(readers, subject, known, tellSoon);
      }
    },
    hostsChanged: () => {
      remotes.clear();
      opened?.followed.hostsChanged();
      opened?.tellSoon();
    },
    dispose: () => {
      opened?.end();
      reads.dispose();
      files.dispose();
    },
  };
}
