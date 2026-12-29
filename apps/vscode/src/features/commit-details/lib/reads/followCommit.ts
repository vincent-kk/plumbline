import type { CommitReader } from '#vscode/tools/commit-facts';
import type { ShownCommit } from '../../types/detailsModel';
import type { CommitSubject } from '../../types/subject';
import type { SideBarDependencies } from '../../types/sideBarDependencies';
import { detailsModel } from '../model/detailsModel';
import { addPullFacts } from './addPullFacts';
import type { FileReads } from './createFileReads';
import type { RemotePages } from './createRemotePages';
import { startFactReads, type ReadFacts } from './startFactReads';

/** What the reads of a commit are made with. */
export interface CommitReaders {
  readonly deps: SideBarDependencies;
  readonly reads: CommitReader;
  readonly files: FileReads;
  readonly remotes: RemotePages;
}

/** A commit that is read while a view shows it. */
export interface FollowedCommit {
  /** What was read of it so far. */
  facts(): ReadFacts;
  /**
   * Gives what to show of it, with what is known of its pull requests now. The pages of the remotes are read
   * once it needs them.
   * @returns Nothing until its names are there, and `failed` when git could not give them.
   */
  model(subject: CommitSubject): ShownCommit | 'failed' | undefined;
  /** Has the pages of the remotes read again, as after a change of the settings about hosts. */
  hostsChanged(): void;
  /** Hears no answer any more. The reads themselves belong to the readers. */
  end(): void;
}

/**
 * Starts every read of a commit.
 * @param known - What an earlier reading found, to be shown until the answers come.
 * @param onMore - Called whenever more is known, never before this returns.
 */
export function followCommit(
  { deps, files, reads, remotes }: CommitReaders,
  subject: CommitSubject,
  known: ReadFacts,
  onMore: () => void,
): FollowedCommit {
  let facts = known;
  let isEnded = false;
  let areRemotesAsked = false;
  const add = (more: ReadFacts) => {
    if (!isEnded) {
      facts = { ...facts, ...more };
      onMore();
    }
  };
  startFactReads(reads, files, subject, add);
  return {
    facts: () => facts,
    model: (shown) => {
      const { info } = facts;
      if (info === undefined || info === 'failed') {
        return info;
      }
      const whole = addPullFacts(deps, shown, info, facts);
      const model = detailsModel(whole, deps.nowSeconds());
      const isOfAnother = model.pulls.some(
        ({ canReview, url }) => url !== undefined && !canReview,
      );
      const isNeeded = isOfAnother || facts.repositoryUrls !== undefined;
      if (isNeeded && !areRemotesAsked) {
        areRemotesAsked = true;
        void remotes
          .of(shown.worktree)
          .then((repositoryUrls) => add({ repositoryUrls }));
      }
      return model;
    },
    hostsChanged: () => {
      areRemotesAsked = false;
    },
    end: () => {
      isEnded = true;
    },
  };
}
