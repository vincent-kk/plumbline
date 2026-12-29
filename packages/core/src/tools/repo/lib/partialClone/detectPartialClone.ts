import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  isNo,
  type GitError,
  type GitRunner,
  type Result,
  type RunOptions,
  type Worktree,
} from '#core/tools/git';
import { PROMISOR_CONFIG_PATTERN } from '../../constants/promisorConfig';

/**
 * Tells whether a worktree's repository is a partial clone (card `bl-10`): some remote
 * has a `promisor` or `partialclonefilter` setting.
 * @returns `true` when `config --get-regexp` finds one (exit 0), `false` when it finds
 *   none (exit 1), or the failure of any other outcome.
 */
export async function detectPartialClone(
  runner: GitRunner,
  wt: Worktree,
  options: Pick<RunOptions, 'limitMs' | 'signal'>,
): Promise<Result<boolean, GitError>> {
  const found = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.config,
      GIT_OPTION.configGetRegexp,
      PROMISOR_CONFIG_PATTERN,
    ],
    { background: true, ...options },
  );
  if (found.ok) {
    return { ok: true, value: true };
  }
  if (isNo(found.error)) {
    return { ok: true, value: false };
  }
  return found;
}
