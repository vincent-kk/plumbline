import type { Sha } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';

/** Some commits of a worktree. */
export interface CommitsOf {
  readonly wt: RepoWorktree;
  readonly commits: readonly Sha[];
}
