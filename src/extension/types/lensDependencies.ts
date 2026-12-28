import type { BlameDependencies } from '@apps/blame';
import type { CodeLensDependencies } from '@apps/code-lens';
import type { SideBarDependencies } from '@apps/commit-details';
import type { GitError, Result } from '@tools/git';
import type { GitUser, RepoWorktree } from '@tools/repo';

/** What the lenses, the blame and `Commit Details` are made of; what they share is made in `createLenses`. */
export type LensDependencies = Omit<
  BlameDependencies,
  'commitReads' | 'commitsBeside' | 'ownCommits' | 'userName'
> &
  CodeLensDependencies &
  SideBarDependencies & {
    /** Reads the worktree's `user.name` and `user.email` (card `len-22`). */
    readonly readUser: (wt: RepoWorktree) => Promise<Result<GitUser, GitError>>;
  };
