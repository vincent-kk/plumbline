import type { Sha } from '#tools/git';
import type { RepoWorktree } from '#tools/repo';

/** Some commits of a worktree. */
export interface CommitsOf {
  readonly wt: RepoWorktree;
  readonly commits: readonly Sha[];
}
