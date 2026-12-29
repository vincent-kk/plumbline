import type { Sha } from '#core/tools/git';
import { listRemotes, orderRemotes, readRemote } from '#core/tools/github';
import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';
import { readEntry } from '../../entry/readEntry';
import { storedPull } from '../../records/storedPull';
import type { TraceContext, TraceJob } from '../../context/traceContext';

/**
 * Reads the stored merged pull requests of commits on no remote, under the repositories the
 * remotes on supported hosts name, `upstream` and `origin` first. Nothing is sent.
 * @returns What changes in the records of the commits: the pull request of those that have one, and
 *   for the others the host of a github.com remote. A remote git cannot read gives neither.
 */
export async function findStoredPulls(
  { runner, store, hosts, nowSeconds }: TraceContext,
  { wt, signal }: TraceJob,
  commits: readonly Sha[],
): Promise<ReadonlyMap<Sha, Partial<TraceRecord>>> {
  const changes = new Map<Sha, Partial<TraceRecord>>();
  let authorHost: TraceRecord['authorHost'];
  const listed = await listRemotes(runner, wt, signal);
  const askedAt = nowSeconds();
  for (const remote of orderRemotes(listed.ok ? listed.value : [])) {
    const left = commits.filter((commit) => !changes.has(commit));
    if (left.length === 0) {
      break;
    }
    const target = await readRemote(runner, wt, remote, hosts(), signal);
    if (!target.ok || target.value.support !== 'supported') {
      continue;
    }
    const { repository } = target.value;
    if (repository.kind === 'github') {
      const { host, kind } = repository;
      authorHost = { host, kind };
    }
    const read = async (commit: Sha) => {
      const kinds = ['found'] as const;
      const entry = await readEntry(store, repository, commit, askedAt, kinds);
      if (entry?.kind === 'found') {
        changes.set(commit, {
          // The link is made for the host of this repository.
          choice: { kind: 'chosen', remote, repository, sameAsOrigin: false },
          github: storedPull(entry, askedAt),
        });
      }
    };
    await Promise.all(left.map(read));
  }
  commits
    .filter((commit) => !changes.has(commit))
    .forEach((commit) => changes.set(commit, { authorHost }));
  return changes;
}
