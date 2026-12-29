import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Result,
  type Sha,
  type Worktree,
} from '#core/tools/git';
import { KEY_ERROR } from '../../constants/errorKinds';
import type { KeyError } from '../../types/blameKey';

/**
 * Finds the last commit that changed `path` at `head` with `rev-list -1` (card `km-1`).
 * @returns The commit, `no-key` when git prints nothing (an untracked path, or bytes
 *   that name no tree entry), or the failure.
 */
export async function readLastChange(
  runner: GitRunner,
  wt: Worktree,
  head: Sha,
  path: Uint8Array,
  signal?: AbortSignal,
): Promise<Result<Sha, KeyError>> {
  const found = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.revList,
      GIT_OPTION.oneCommit,
      head,
      GIT_OPTION.beforePaths,
      Buffer.from(path).toString(),
    ],
    { background: true, signal },
  );
  if (!found.ok) {
    return found;
  }
  const commit = Buffer.from(found.value).toString().trim();
  return commit === ''
    ? { ok: false, error: { kind: KEY_ERROR.noKey } }
    : { ok: true, value: commit };
}
