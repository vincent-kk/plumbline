import {
  countingRunner,
  testRunner,
} from '#core/__tests__/helpers/countingRunner';
import type { CacheStore } from '#core/tools/cache-store';
import { createMemoryCacheStore } from '#core/tools/cache-store/lib/memory/createMemoryCacheStore';
import type { GitRunner, Sha } from '#core/tools/git';
import type {
  CommitPulls,
  GithubFailure,
  GithubRepository,
  RemoteHosts,
  RequestStop,
} from '#core/tools/github';
import type { NumberedPulls } from '#core/tools/github/types/pulls';
import type { RepoWorktree } from '#core/tools/repo';
import type { PullTrace } from '../../types/pullTrace';
import { createPullTracer } from '../../lib/tracer/createPullTracer';

export const NOW = 1_800_000_000;

/** A merged pull request of `o/r`. */
export const merged = (number: number) => ({
  number,
  state: 'merged' as const,
  mergedAt: 1_700_000_000,
  baseRef: 'main',
  repository: { owner: 'o', repo: 'r' },
});
export const open = (number: number) => ({
  ...merged(number),
  state: 'open' as const,
  mergedAt: undefined,
});

/** What tests of their own look at: `pulls.test.ts` and `trace.test.ts`. */
const TOLD_ELSEWHERE: readonly string[] = ['pulls', 'repositoryUrl'];

/** A trace without the pull requests it tells of and the page of their repository. */
export const withoutPulls = (trace: PullTrace | undefined) =>
  Object.fromEntries(
    Object.entries(trace ?? {}).filter(
      ([name]) => !TOLD_ELSEWHERE.includes(name),
    ),
  );

/** What the fake GitHub says about a commit. */
export type Said = Partial<CommitPulls> | GithubFailure;

/** What it says about numbers; those it does not name are issues unless `noPulls` tells which are. */
type SaidNumbers = Pick<NumberedPulls, 'pulls'> & Partial<NumberedPulls>;

/**
 * A tracer on real git with a fake GitHub that records the commits it is asked about.
 * @param options.say - The answer for a commit; without one GitHub knows no pull request.
 */
export function tracerFixture(
  options: {
    say?: (commit: Sha) => Said | undefined;
    store?: CacheStore;
    runner?: GitRunner;
    hosts?: RemoteHosts;
    commitsKept?: number;
    onChange?: (wt: RepoWorktree) => void;
  } = {},
) {
  const { runner, calls, running } = countingRunner(
    options.runner ?? testRunner(),
  );
  const store = options.store ?? createMemoryCacheStore();
  const asked: string[] = [];
  /** The numbers of each request about the numbers in titles. */
  const askedNumbers: (readonly number[])[] = [];
  const signals: (AbortSignal | undefined)[] = [];
  /** How many commits each request was about; one by REST counts as `rest`. */
  const requests: ('rest' | number)[] = [];
  const state = {
    say: options.say ?? (() => undefined),
    /** What it says about numbers; without an answer each is an issue. */
    sayNumbers: (_numbers: readonly number[]): SaidNumbers | GithubFailure => ({
      pulls: [],
    }),
    /** What GraphQL alone says in place of an answer. */
    graphqlFailure: undefined as GithubFailure | undefined,
    now: NOW,
    hosts: options.hosts ?? { enterpriseHosts: [], sshHostAliases: {} },
    changes: 0,
    mayAsk: true,
    /** The mail addresses of the authors that can be read; without any the user wants no pictures. */
    mails: undefined as ReadonlyMap<Sha, string> | undefined,
    /** How long a reading of them takes. */
    mailMs: 0,
    /** The commits of each reading of them. */
    mailReads: [] as (readonly Sha[])[],
    /** Whether requests wait for a free connection, as while many are on their way. */
    isQueued: false,
    defaultBranch: undefined as string | undefined,
  };
  let gate: Promise<void> | undefined;
  let release: () => void = () => undefined;
  /** What ends a request at any time, and what ends it until it leaves. */
  const endsOf = (stop: RequestStop | undefined) =>
    stop !== undefined && 'unsent' in stop
      ? stop
      : { signal: stop, unsent: undefined };
  /** Lets a request leave. @returns Whether it did. */
  const leaves = async (stop: RequestStop | undefined) => {
    const { signal, unsent } = endsOf(stop);
    while (state.isQueued && !signal?.aborted && !unsent?.aborted) {
      await new Promise((done) => setTimeout(done, 5));
    }
    return !signal?.aborted && !unsent?.aborted;
  };
  const CANCELLED = { ok: false, error: { kind: 'cancelled' } } as const;
  const reply = async (
    { owner }: GithubRepository,
    commits: readonly Sha[],
    stop: RequestStop | undefined,
    size: 'rest' | number,
  ) => {
    if (!(await leaves(stop))) {
      return CANCELLED;
    }
    const { signal } = endsOf(stop);
    requests.push(size);
    asked.push(...commits.map((commit) => `${owner} ${commit}`));
    signals.push(signal);
    await gate;
    if (signal?.aborted) {
      return CANCELLED;
    }
    const said = commits.map((commit) => ({
      commit,
      known: true,
      complete: true,
      pulls: [],
      ...state.say(commit),
    }));
    const failure =
      (size === 'rest' ? undefined : state.graphqlFailure) ??
      said.find((one) => 'kind' in one);
    return failure === undefined
      ? ({
          ok: true,
          value: { commits: said, defaultBranch: state.defaultBranch },
        } as const)
      : ({ ok: false, error: failure as unknown as GithubFailure } as const);
  };
  const tracer = createPullTracer({
    runner,
    store,
    ...(options.commitsKept && { commitsKept: options.commitsKept }),
    client: {
      pullsOfCommit: async (repository, commit, stop) => {
        const said = await reply(repository, [commit], stop, 'rest');
        if (!said.ok) {
          return said;
        }
        // REST tells no author of a commit.
        const commits = said.value.commits.map((one) => ({
          ...one,
          authorPicture: undefined,
        }));
        return { ok: true, value: { ...said.value, commits } };
      },
      pullsOfCommits: (repository, commits, stop) =>
        reply(repository, commits, stop, commits.length),
      pullsByNumber: async (_, numbers, stop) => {
        if (!(await leaves(stop))) {
          return CANCELLED;
        }
        const { signal } = endsOf(stop);
        askedNumbers.push(numbers);
        await gate;
        const said = signal?.aborted
          ? ({ kind: 'cancelled' } as const)
          : state.sayNumbers(numbers);
        if ('kind' in said) {
          return { ok: false, error: said };
        }
        const named = said.pulls.map(({ number }) => number);
        const noPulls = numbers.filter((number) => !named.includes(number));
        return { ok: true, value: { noPulls, ...said } };
      },
    },
    hosts: () => state.hosts,
    mayAsk: () => state.mayAsk,
    mailReader: () => {
      const { mailReads, mails } = state;
      return (
        mails &&
        (async (_, commits) => {
          mailReads.push(commits);
          await new Promise((done) => setTimeout(done, state.mailMs));
          return new Map(
            [...mails].filter(([commit]) => commits.includes(commit)),
          );
        })
      );
    },
    nowSeconds: () => state.now,
    onChange: (wt) => {
      state.changes += 1;
      options.onChange?.(wt);
    },
  });
  return {
    tracer,
    store,
    calls,
    asked,
    askedNumbers,
    requests,
    signals,
    state,
    /**
     * Waits until no git call runs and none was started for five turns in a row. A time alone
     * would be over before a call has ended when the machine is busy.
     */
    quiet: async () => {
      let turns = 0;
      while (turns < 5) {
        const before = calls.length;
        await new Promise((done) => setTimeout(done, 20));
        turns = running() === 0 && calls.length === before ? turns + 1 : 0;
      }
    },
    /**
     * Holds every answer of GitHub until `release`.
     * @returns A way to let go only the requests sent before the next `hold`.
     */
    hold: () => {
      gate = new Promise((done) => (release = done));
      return release;
    },
    release: () => {
      gate = undefined;
      release();
    },
  };
}
