import type { PullAnswer, PullGroup, ToldCommit } from '../../types/answers';
import { pullAnswer } from './pullAnswer';

/**
 * Puts the commits of one pull request together, and those of which the same is known. The groups and their commits keep the order
 * in which they were given.
 * @param pulls - What is known of each commit.
 */
export function groupByPull<C extends ToldCommit>(
  commits: readonly C[],
  pulls: ReadonlyMap<string, PullAnswer>,
): readonly PullGroup<C>[] {
  const groups = new Map<string, { answer: PullAnswer; commits: C[] }>();
  for (const commit of commits) {
    const answer = pulls.get(commit.id) ?? pullAnswer(undefined);
    const key = JSON.stringify(answer);
    const group = groups.get(key) ?? { answer, commits: [] };
    groups.set(key, group);
    group.commits.push(commit);
  }
  return [...groups.values()].map(({ answer, commits: own }) => ({
    ...answer,
    commits: own,
  }));
}
