import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '#core/tools/git';
import type { RemoteHosts, RemoteTarget } from '../../types/remote';
import { identifyRemote } from './identifyRemote';
import { parseRemoteAddress } from './parseRemoteAddress';

/**
 * Reads what a remote points to (card `gh-2`), as a background call.
 * @param wt - A worktree of the repository.
 * @param remote - The remote's name, as the configuration holds it.
 * @param hosts - The user's settings about hosts.
 * @returns The target, which never holds the address; or git's failure, such as exit 2 for
 *   a remote that does not exist.
 */
export async function readRemote(
  runner: GitRunner,
  wt: Worktree,
  remote: string,
  hosts: RemoteHosts,
  signal?: AbortSignal,
): Promise<Result<RemoteTarget, GitError>> {
  const printed = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.remote,
      GIT_OPTION.remoteGetUrl,
      GIT_OPTION.beforePaths,
      remote,
    ],
    { background: true, signal },
  );
  return printed.ok
    ? {
        ok: true,
        value: identifyRemote(
          parseRemoteAddress(Buffer.from(printed.value).toString()),
          hosts,
        ),
      }
    : printed;
}
