import {
  GIT_OPTION,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
} from '#tools/git';
import type { RepoWorktree } from '../../types/repoWorktree';
import { findBehind } from './findBehind';
import { listTimed } from './listTimed';
import { readCutCommits } from './readCutCommits';

/**
 * Gives those of some commits that a history can have although git does not find them in it, since a shallow clone ends before them.
 * @param of.commits - Full ids of commits that git says are not in the history.
 * @param of.base - What the history begins at: commits, and options of git that name some, such as `--remotes`.
 * @returns None for a whole repository; or the git failure.
 */
export async function listBehindEnd(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  of: { readonly base: readonly string[]; readonly commits: readonly Sha[] },
  signal?: AbortSignal,
): Promise<Result<readonly Sha[], GitError>> {
  const { base, commits } = of;
  const cut = await readCutCommits(wt);
  // Without a beginning git would take `HEAD`.
  if (cut.size === 0 || commits.length === 0 || base.length === 0) {
    return { ok: true, value: [] };
  }
  const named = [GIT_OPTION.noWalk, ...commits];
  const listed = await listTimed(runner, wt, named, signal);
  if (!listed.ok) {
    return listed;
  }
  const oldestFirst = listed.value.toSorted((a, b) => a.time - b.time);
  const from = { base, cut };
  return findBehind(runner, wt, oldestFirst, from, Infinity, signal);
}
