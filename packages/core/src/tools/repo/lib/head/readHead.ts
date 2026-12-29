import type {
  GitError,
  GitRunner,
  Result,
  Sha,
  Worktree,
} from '#core/tools/git';
import { resolveCommit } from '../commit/resolveCommit';

/**
 * Reads the commit `HEAD` points at, through the `git` module (card `repo-2`: a watch
 * event only says it may have changed).
 * @returns The commit, `undefined` on an unborn branch (exit 1 of `--verify -q`), or
 *   the failure.
 */
export async function readHead(
  runner: GitRunner,
  wt: Worktree,
  signal?: AbortSignal,
): Promise<Result<Sha | undefined, GitError>> {
  return resolveCommit(runner, wt, 'HEAD', signal);
}
