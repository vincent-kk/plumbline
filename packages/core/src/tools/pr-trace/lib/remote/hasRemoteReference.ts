import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '#core/tools/git';
import {
  IGNORE_BROKEN_REFERENCES,
  REMOTE_REFERENCES,
} from '../../constants/references';

/**
 * Tells whether a repository has any remote-tracking reference, in one background call. The
 * worktree of a bare clone has none, so nothing tells there which commits were pushed.
 */
export async function hasRemoteReference(
  runner: GitRunner,
  wt: Worktree,
  signal?: AbortSignal,
): Promise<Result<boolean, GitError>> {
  const listed = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.revList,
      GIT_OPTION.oneCommit,
      IGNORE_BROKEN_REFERENCES,
      REMOTE_REFERENCES,
    ],
    { background: true, signal },
  );
  return listed.ok ? { ok: true, value: listed.value.length > 0 } : listed;
}
