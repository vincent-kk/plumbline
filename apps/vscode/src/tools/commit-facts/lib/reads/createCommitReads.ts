import { COMMIT_READS } from '#vscode/tools/commit-facts/constants/commitReads';
import type { CommitSources } from '#vscode/tools/commit-facts/types/commitHistory';
import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { createKeptReads } from './createKeptReads';
import { startCommitReads, type CommitReads } from './startCommitReads';

/** What is read of commits, kept for whoever asks for the same one next. */
export interface CommitReader {
  /** Gives the reads of a commit, and starts them when there are none. */
  of(wt: RepoWorktree, commit: Sha): CommitReads;
  /** Ends and forgets what was read of a worktree, whose repository may answer otherwise now. */
  forget(wt: RepoWorktree): void;
  dispose(): void;
}

/**
 * Creates the reads. Whoever shows the same commit shares them, so that git is asked once; whoever forgets them by itself
 * needs its own, for that ends those of the others too.
 */
export function createCommitReads(deps: CommitSources): CommitReader {
  const reads = createKeptReads<CommitReads>(COMMIT_READS.kept);
  return {
    of: (wt, commit) =>
      reads.of(`${wt.gitDir}\0${commit}`, (options) =>
        startCommitReads(deps, wt, commit, options),
      ),
    forget: ({ gitDir }) => reads.forget(`${gitDir}\0`),
    dispose: () => reads.forget(''),
  };
}
