import type { RepoWorktree } from '@plumbline/core/tools/repo';

/** A pull request by its page, and the worktree it is opened for. */
export interface PullPage {
  readonly worktree: RepoWorktree;
  readonly url: string;
}

/**
 * Reads the pull request that a button names.
 * @returns `undefined` for the argument of another caller, such as a link to a line.
 */
export function readPullPage(args: unknown): PullPage | undefined {
  return typeof args === 'object' &&
    args !== null &&
    'worktree' in args &&
    'url' in args &&
    typeof args.url === 'string'
    ? { worktree: args.worktree as RepoWorktree, url: args.url }
    : undefined;
}
