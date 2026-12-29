import type { GitError, GitRunner, Result, Sha } from '#core/tools/git';
import {
  readRemote,
  REMOTE_NAME,
  type ReadRemote,
  type RemoteHosts,
  type RemoteTarget,
} from '#core/tools/github';
import type { RepoWorktree } from '#core/tools/repo';
import type { Reach } from '../reach/createReach';

/** What the remotes of a worktree are looked for with. */
export interface Placing {
  readonly runner: GitRunner;
  readonly reach: Reach;
  readonly wt: RepoWorktree;
  readonly hosts: RemoteHosts;
}

/** Which remotes contain each commit. */
export interface Holders {
  /** In the order of the remotes; it ends at the first that settles the choice. */
  readonly holders: ReadonlyMap<Sha, readonly ReadRemote[]>;
  /** What `origin` points to, also when it contains none of the commits. */
  readonly origin: RemoteTarget | undefined;
}

/**
 * Finds the remotes whose remote-tracking references contain commits. A commit in
 * `upstream` or `origin` on a supported host is looked for in no further remote.
 * @param commits - Full ids of commits that some remote-tracking reference contains.
 * @param names - The remotes, as `orderRemotes` orders them.
 */
export async function findHolders(
  { hosts, reach, runner, wt }: Placing,
  commits: readonly Sha[],
  names: readonly string[],
  signal?: AbortSignal,
): Promise<Result<Holders, GitError>> {
  const preferred: readonly string[] = Object.values(REMOTE_NAME);
  const holders = new Map(commits.map((id): [Sha, ReadRemote[]] => [id, []]));
  let origin: RemoteTarget | undefined;
  let left = commits;
  for (const remote of names) {
    const isOrigin = remote === REMOTE_NAME.origin;
    if (left.length === 0 && !isOrigin) {
      continue;
    }
    const read = await readRemote(runner, wt, remote, hosts, signal);
    if (!read.ok) {
      return read;
    }
    const target = read.value;
    origin = isOrigin ? target : origin;
    const outside = await reach.outside(wt, left, remote, signal);
    if (!outside.ok) {
      return outside;
    }
    left
      .filter((commit) => !outside.value.includes(commit))
      .forEach((commit) => holders.get(commit)?.push({ remote, target }));
    if (preferred.includes(remote) && target.support === 'supported') {
      left = outside.value;
    }
  }
  return { ok: true, value: { holders, origin } };
}
