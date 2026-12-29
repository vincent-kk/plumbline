import type {
  GitError,
  GitRunner,
  Result,
  Sha,
  Worktree,
} from '#core/tools/git';
import { isInside } from './isInside';

/**
 * How many commits git is asked about at once. A repository has six places for calls, and what the user presses gets one
 * of the others.
 */
const AT_ONCE = 4;

/**
 * Tells which commits a base does not contain, whatever the commit times say, by a background call for each of them.
 * @returns They in the order given, or the failure of the first call that has one.
 */
export async function listNotInside(
  runner: GitRunner,
  wt: Worktree,
  commits: readonly Sha[],
  base: Sha,
  signal?: AbortSignal,
): Promise<Result<readonly Sha[], GitError>> {
  const outside: Sha[] = [];
  for (let first = 0; first < commits.length; first += AT_ONCE) {
    const checked = await Promise.all(
      commits.slice(first, first + AT_ONCE).map(async (commit) => ({
        commit,
        inside: await isInside(runner, wt, { commit, base }, signal),
      })),
    );
    for (const { commit, inside } of checked) {
      if (!inside.ok) {
        return inside;
      }
      if (!inside.value) {
        outside.push(commit);
      }
    }
  }
  return { ok: true, value: outside };
}
