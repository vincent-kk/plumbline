import type { GitError, GitRunner, Result, Worktree } from '#core/tools/git';
import { REMOTE_NAME } from '../../constants/remotes';
import type { GithubRepository, RemoteHosts } from '../../types/remote';
import type { RemoteChoice } from '../../types/remoteChoice';
import { chooseAmong, type ReadRemote } from './chooseAmong';
import { listRemotes } from './listRemotes';
import { orderRemotes } from './orderRemotes';
import { readRemote } from './readRemote';
import { repositoryName } from './repositoryName';

/** The repositories a worktree's remotes name, for a user who may choose one. */
export interface Candidates {
  /** Each repository once, by the first remote that names it. */
  readonly candidates: readonly {
    readonly remote: string;
    readonly repository: GithubRepository;
  }[];
  /** The one to begin with, or why there is none. */
  readonly choice: RemoteChoice;
}

/**
 * Reads every remote of a worktree, where `chooseRemote` stops at the first that decides.
 * @param hosts - The user's settings about hosts.
 */
export async function readCandidates(
  runner: GitRunner,
  wt: Worktree,
  hosts: RemoteHosts,
): Promise<Result<Candidates, GitError>> {
  const listed = await listRemotes(runner, wt);
  if (!listed.ok) {
    return listed;
  }
  const remotes: ReadRemote[] = [];
  for (const remote of orderRemotes(listed.value)) {
    const target = await readRemote(runner, wt, remote, hosts);
    if (!target.ok) {
      return target;
    }
    remotes.push({ remote, target: target.value });
  }
  const found = new Map<string, Candidates['candidates'][number]>();
  for (const { remote, target } of remotes) {
    if (target.support === 'supported') {
      const { repository } = target;
      const name = repositoryName(repository);
      found.set(name, found.get(name) ?? { remote, repository });
    }
  }
  const origin = remotes.find(({ remote }) => remote === REMOTE_NAME.origin);
  return {
    ok: true,
    value: {
      candidates: [...found.values()],
      choice: chooseAmong(remotes, origin?.target),
    },
  };
}
