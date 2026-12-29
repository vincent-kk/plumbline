import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { PullAnswer } from '../../types/answers';
import type { Session } from '../../types/session';
import { pullAnswer } from './pullAnswer';

/** The tracer keeps commits by who shows them. */
const VIEW = 'command';

/**
 * Finds the pull requests of commits, all of them at once: from the cache, else from GitHub in as few requests as it takes.
 * @returns What is known of each, once nothing more is on its way.
 */
export async function lookUpPulls(
  { learnServers, tracer }: Pick<Session, 'learnServers' | 'tracer'>,
  wt: RepoWorktree,
  commits: readonly Sha[],
): Promise<ReadonlyMap<Sha, PullAnswer>> {
  if (commits.length > 0) await learnServers(wt);
  tracer.watch(VIEW, wt, commits);
  await tracer.settled(wt, commits);
  return new Map(
    commits.map((commit) => [commit, pullAnswer(tracer.get(wt, commit))]),
  );
}
