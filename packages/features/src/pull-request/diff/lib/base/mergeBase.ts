import {
  GIT_ERROR,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
  type Worktree,
} from '@plumbline/tools/git';
import type { PullBase } from '../../types/pullBase';
import { isCut } from './isCut';

/** Lists every best common ancestor instead of one. */
const ALL = '--all';

/**
 * Finds the best common ancestor of two commits.
 * @returns It, the first when there are several; `undefined` when there is none, when a commit is not there, or when a
 *   shallow clone cannot tell; or the failure of git itself.
 */
export async function mergeBase(
  runner: GitRunner,
  wt: Worktree,
  one: Sha,
  other: Sha,
  signal?: AbortSignal,
): Promise<Result<PullBase | undefined, GitError>> {
  const found = await runner.run(
    wt,
    [GIT_SUBCOMMAND.mergeBase, ALL, one, other],
    { background: true, signal },
  );
  if (found.ok) {
    const [commit = '', ...others] = Buffer.from(found.value)
      .toString()
      .trim()
      .split('\n');
    const cut = await isCut(
      runner,
      wt,
      [one, other],
      [commit, ...others],
      signal,
    );
    if (!cut.ok || cut.value) {
      return cut.ok ? { ok: true, value: undefined } : cut;
    }
    return { ok: true, value: { commit, isOneOfSeveral: others.length > 0 } };
  }
  const { kind } = found.error;
  return kind === GIT_ERROR.exit || kind === GIT_ERROR.fatal
    ? { ok: true, value: undefined }
    : found;
}
