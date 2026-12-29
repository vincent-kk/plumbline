import type {
  GithubClient,
  GithubFailure,
  RequestStop,
} from '#core/tools/github';
import { createPullsLookup } from '../../lib/lookup/createPullsLookup';
import { UPSTREAM } from './historyFixture';

export const FAILED: GithubFailure = { kind: 'failed', reason: 'status-502' };
/** Ids of commits that differ in their last digits. */
export const commits = (count: number) =>
  Array.from({ length: count }, (_, n) => String(n).padStart(40, '0'));

/** A lookup over a client that records the size of each request; 0 is a single one. */
export function lookupSetup(
  answer: (
    size: number,
    index: number,
    asked: readonly string[],
  ) => GithubFailure | void,
) {
  const signals: unknown[] = [];
  const sizes: number[] = [];
  let requests = 0;
  let running = 0;
  let most = 0;
  const reply = async (
    size: number,
    asked: readonly string[],
    signal?: RequestStop,
  ) => {
    sizes.push(size);
    signals.push(signal);
    const failure = answer(size, requests, asked);
    requests += 1;
    running += 1;
    most = Math.max(most, running);
    await new Promise((done) => setTimeout(done, 1));
    running -= 1;
    return failure
      ? ({ ok: false, error: failure } as const)
      : ({
          ok: true,
          value: {
            commits: asked.map((commit) => ({
              commit,
              known: true,
              complete: true,
              pulls: [],
            })),
          },
        } as const);
  };
  const client: Pick<GithubClient, 'pullsOfCommit' | 'pullsOfCommits'> = {
    pullsOfCommit: (_, commit, signal) => reply(0, [commit], signal),
    pullsOfCommits: (_, asked, signal) => reply(asked.length, asked, signal),
  };
  const lookup = createPullsLookup(client);
  const ask = async (
    count: number,
    repository = UPSTREAM,
    signal?: AbortSignal,
    asked = commits(count),
  ) => {
    const answered: string[] = [];
    const failure = await lookup(
      repository,
      asked,
      (value) => answered.push(...value.commits.map((one) => one.commit)),
      signal,
    );
    return { failure, answered };
  };
  return { ask, sizes, signals, most: () => most };
}
