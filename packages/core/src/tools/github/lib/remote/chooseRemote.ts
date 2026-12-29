import type { GitError, GitRunner, Result, Worktree } from '#core/tools/git';
import type { RemoteHosts } from '../../types/remote';
import { readRemote } from './readRemote';
import { NO_REMOTE, REMOTE_NAME } from '../../constants/remotes';
import type { RemoteChoice } from '../../types/remoteChoice';
import { chooseAmong, type ReadRemote } from './chooseAmong';
import { listRemotes } from './listRemotes';
import { orderRemotes } from './orderRemotes';

/**
 * Chooses a remote without looking at what it contains, for a commit the user asks about
 * and for a repository without remote-tracking references.
 * @param hosts - The user's settings about hosts.
 * @returns The choice, or the failure of a git call.
 */
export async function chooseRemote(
  runner: GitRunner,
  wt: Worktree,
  hosts: RemoteHosts,
  signal?: AbortSignal,
): Promise<Result<RemoteChoice, GitError>> {
  const listed = await listRemotes(runner, wt, signal);
  if (!listed.ok) {
    return listed;
  }
  const remotes: ReadRemote[] = [];
  const choose = () =>
    chooseAmong(
      remotes,
      remotes.find(({ remote }) => remote === REMOTE_NAME.origin)?.target,
    );
  const preferred: readonly string[] = Object.values(REMOTE_NAME);
  for (const remote of orderRemotes(listed.value)) {
    const choice = choose();
    const isSettled =
      choice.kind === 'chosen'
        ? preferred.includes(choice.remote)
        : choice.reason === NO_REMOTE.undecided;
    if (isSettled && !preferred.includes(remote)) {
      break;
    }
    const target = await readRemote(runner, wt, remote, hosts, signal);
    if (!target.ok) {
      return target;
    }
    remotes.push({ remote, target: target.value });
  }
  const choice = choose();
  return {
    ok: true,
    value:
      choice.kind === 'chosen' ? { ...choice, byAddressOnly: true } : choice,
  };
}
