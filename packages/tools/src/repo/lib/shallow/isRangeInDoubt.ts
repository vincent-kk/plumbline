import type { GitError, GitRunner, Result, Sha } from '#tools/git';
import type { RepoWorktree } from '../../types/repoWorktree';
import { findBehind } from './findBehind';
import { listTimed } from './listTimed';
import { readCutCommits } from './readCutCommits';

/** Lists none before one that it is built on. */
const ORDER = ['--topo-order', '--reverse'];

/**
 * Tells whether the end of a shallow clone can make the commits that `head` has and `base` has not wrong: some can be missing, or
 * `base` can have some of them behind the end.
 * @param range.base - A commit, or an option of git that names several, such as `--remotes`.
 * @returns Whether it can, never for a whole repository; or the git failure.
 */
export async function isRangeInDoubt(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  { base, head }: { readonly base: string; readonly head: Sha },
  signal?: AbortSignal,
): Promise<Result<boolean, GitError>> {
  const cut = await readCutCommits(wt);
  if (cut.size === 0) {
    return { ok: true, value: false };
  }
  const range = [...ORDER, head, '--not', base];
  const listed = await listTimed(runner, wt, range, signal);
  if (!listed.ok) {
    return listed;
  }
  if (listed.value.some(({ id }) => cut.has(id))) {
    return { ok: true, value: true };
  }
  const from = { base: [base], cut };
  const behind = await findBehind(runner, wt, listed.value, from, 1, signal);
  return behind.ok ? { ok: true, value: behind.value.length > 0 } : behind;
}
