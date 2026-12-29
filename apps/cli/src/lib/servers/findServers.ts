import type { CacheStore } from '@plumbline/core/tools/cache-store';
import type { GitRunner } from '@plumbline/core/tools/git';
import {
  listRemotes,
  readRemote,
  type GithubClient,
} from '@plumbline/core/tools/github';
import type { RepoWorktree } from '@plumbline/core/tools/repo';

/** The cache has an entry here for each server that `gh` was signed in to; its key is the name, and its value says nothing. */
const NAMESPACE = 'enterprise-server';
const IS_KNOWN = Uint8Array.of(1);
/** With these settings every host but github.com is told by its name. */
const NO_HOSTS = { enterpriseHosts: [], sshHostAliases: {} };

/** What the servers are found with. */
export interface ServerSearch {
  readonly runner: GitRunner;
  readonly store: Pick<CacheStore, 'get' | 'put'>;
  readonly client: Pick<GithubClient, 'isSignedInTo'>;
  /** Whether `gh` is not started; only the servers of an earlier run are found then. */
  readonly isOffline: boolean;
}

/**
 * Finds the GitHub Enterprise servers among the remotes of a repository: those that `gh` is signed in to, or was once. That one of
 * them is not signed in to any more shows when it is asked, since nothing is sent without a token.
 */
export async function findServers(
  { client, isOffline, runner, store }: ServerSearch,
  wt: RepoWorktree,
): Promise<readonly string[]> {
  const listed = await listRemotes(runner, wt);
  const remotes = await Promise.all(
    (listed.ok ? listed.value : []).map((remote) =>
      readRemote(runner, wt, remote, NO_HOSTS),
    ),
  );
  const others = new Set(
    remotes.flatMap((read) =>
      read.ok && 'host' in read.value ? [read.value.host] : [],
    ),
  );
  const isServer = async (host: string) => {
    const key = Buffer.from(host);
    if ((await store.get(NAMESPACE, key)) !== undefined) return true;
    if (isOffline || !(await client.isSignedInTo(host))) return false;
    await store.put(NAMESPACE, key, IS_KNOWN);
    return true;
  };
  return (
    await Promise.all(
      [...others].map(async (host) => ((await isServer(host)) ? [host] : [])),
    )
  ).flat();
}
