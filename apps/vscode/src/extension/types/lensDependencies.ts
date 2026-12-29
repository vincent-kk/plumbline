import type { BlameDependencies } from '#vscode/features/blame';
import type { CodeLensDependencies } from '#vscode/features/code-lens';
import type { SideBarDependencies } from '#vscode/features/commit-details';
import type { GitError, Result } from '@plumbline/core/tools/git';
import type { GitUser, RepoWorktree } from '@plumbline/core/tools/repo';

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
