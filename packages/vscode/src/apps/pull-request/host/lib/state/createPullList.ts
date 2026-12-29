import {
  repositoryName,
  waitFor,
  waitLeft,
  type GithubFailure,
  type PullListKind,
  type Wait,
} from '@plumbline/core/tools/github';
import type { ListState, Place, Unexpected } from '../../types/review';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import { attempt } from './attempt';
import { findPlaces, type Places } from './findPlaces';
import { findWorktree } from './findWorktree';
import { githubProblem } from './githubProblem';
import { placesElsewhere } from './placesElsewhere';

const EMPTY: ListState = {
  ...{ places: [], pulls: [], marks: 'here', reviews: new Map() },
  isLoading: false,
};

/** The list of pull requests and what the user does with it. */
export interface PullList {
  state(): ListState;
  /**
   * Asks for the first page, also again for the same kind.
   * @param other - The worktree to go to. When omitted it stays with the one it lists, and begins with the one the
   *   user works in.
   */
  show(kind: PullListKind, other?: Place['worktree']): Promise<void>;
  /** Asks for the next page, when there is one and no request is running. */
  more(): Promise<void>;
  /** Asks again for what failed. */
  retry(): Promise<void>;
  /** Remembers a repository for its worktree in this window. */
  choose(place: Place): void;
  /** Finds the repository of a worktree, with the user's choice. */
  placesOf(worktree: Place['worktree']): Promise<Places>;
  dispose(): void;
}

/**
 * Creates the list. It asks GitHub only from `show`, `more` and `retry`: for a page, and then for the marks of its rows.
 * @param changed - Called after every change of the state.
 * @param onRows - Called with the rows that came, as to read what the user did with them.
 */
export function createPullList(
  deps: Pick<
    ReviewDependencies,
    | 'currentWorktree'
    | 'listPulls'
    | 'nowSeconds'
    | 'pullMarks'
    | 'readCandidates'
    | 'worktrees'
  >,
  changed: () => void,
  onRows: (
    place: Place,
    viewer: string,
    numbers: readonly number[],
  ) => Promise<void>,
): PullList {
  let state = EMPTY;
  let running = new AbortController();
  /** The worktree of the list. */
  let listed: Place['worktree'] | undefined;
  /** Counts the first pages that were asked for; a further page changes no repository. */
  let turn = 0;
  /** The names of the chosen repositories, by common git folder. */
  const chosen = new Map<string, string>();
  /** The limit of each host. */
  const limits = new Map<string, Wait>();
  const set = (next: ListState) => {
    state = next;
    changed();
  };
  /** Ends the request before, whose answer is dropped. */
  const begin = () => {
    running.abort();
    running = new AbortController();
    return running.signal;
  };
  const placesOf: PullList['placesOf'] = (worktree) =>
    findPlaces(deps, worktree, chosen.get(worktree.commonDir));
  /** Makes the problem of a request, and remembers the limit that it tells of. */
  const problemOf = (error: GithubFailure | Unexpected, host: string) => {
    const now = deps.nowSeconds();
    const problem = githubProblem(error, host, now);
    if (problem.kind === 'github' && problem.limitedUntil !== undefined) {
      limits.set(host, waitFor(problem.limitedUntil - now, now));
    }
    return problem;
  };
  const askMarks = async (
    { repository }: Place,
    numbers: readonly number[],
    signal: AbortSignal,
  ) => {
    if (numbers.length === 0) {
      return;
    }
    const told = await attempt(() =>
      deps.pullMarks(repository, numbers, signal),
    );
    if (signal.aborted) {
      return;
    }
    if (told.ok) {
      const reviews = new Map([...state.reviews, ...told.value]);
      set({ ...state, marks: 'here', reviews });
    } else {
      problemOf(told.error, repository.host);
      set({ ...state, marks: 'failed' });
    }
  };
  const ask = async (signal: AbortSignal, after?: string) => {
    const { kind, place, pulls } = state;
    if (kind === undefined || place === undefined) {
      return;
    }
    const { repository } = place;
    const limit = waitLeft(limits.get(repository.host), deps.nowSeconds());
    const page =
      limit !== undefined
        ? ({
            ok: false,
            error: { kind: 'rate-limited', resetAt: limit.until },
          } as const)
        : await attempt(() => deps.listPulls(kind, repository, after, signal));
    if (signal.aborted) {
      return;
    }
    // Others may have been found meanwhile.
    const same = { ...state, next: undefined };
    if (!page.ok) {
      const problem = problemOf(page.error, repository.host);
      const kept = after === undefined ? {} : { next: after };
      set({ ...same, ...kept, isLoading: false, problem });
      return;
    }
    // A pull request that changed meanwhile moves to a page that was read already.
    const known = new Set(pulls.map(({ number }) => number));
    const added = page.value.pulls.filter(({ number }) => !known.has(number));
    const { counts, next, viewer } = page.value;
    set({
      ...{ ...same, isLoading: false, pulls: [...pulls, ...added] },
      viewer,
      marks: added.length > 0 ? 'waiting' : same.marks,
      ...(counts && { counts }),
      ...(next !== undefined && { next }),
    });
    const numbers = added.map(({ number }) => number);
    await Promise.all([
      askMarks(place, numbers, signal),
      onRows(place, viewer, numbers),
    ]);
  };
  const show: PullList['show'] = async (kind, other) => {
    const signal = begin();
    const mine = (turn += 1);
    const { counts, place } = other === undefined ? state : EMPTY;
    // Another list of the same state has the same numbers.
    const isCounted = counts && state.kind?.state === kind.state;
    const kept = { ...(place && { place }), ...(isCounted && { counts }) };
    listed = other ?? listed;
    set({ ...EMPTY, ...kept, kind, isLoading: true });
    const readWindow = () => deps.worktrees().catch(() => []);
    const { gitDir } = listed ?? {};
    const all = gitDir === undefined ? undefined : await readWindow();
    const worktree =
      all?.find((one) => one.gitDir === gitDir) ?? (await findWorktree(deps));
    const found: Places =
      'problem' in worktree
        ? { places: [], ...worktree }
        : await placesOf(worktree);
    if (signal.aborted) {
      return;
    }
    const nameOf = (one: Place | undefined) =>
      one && repositoryName(one.repository);
    const isSame = nameOf(place) === nameOf(found.place);
    set({
      ...{ ...EMPTY, kind, ...found, isLoading: found.place !== undefined },
      ...(isSame && isCounted && { counts }),
    });
    if ('problem' in worktree) {
      return;
    }
    listed = found.places.length > 0 ? worktree : listed;
    const lookAround = async () => {
      const window = all ?? (await readWindow());
      const others = await placesElsewhere(deps, window, worktree);
      if (mine === turn && others.length > 0) {
        set({ ...state, places: [...state.places, ...others] });
      }
    };
    await Promise.all([ask(signal), lookAround()]);
  };
  const more = async () => {
    if (state.next !== undefined && !state.isLoading) {
      const signal = begin();
      set({ ...state, isLoading: true, problem: undefined });
      await ask(signal, state.next);
    }
  };
  return {
    state: () => state,
    ...{ more, placesOf, show },
    retry: async () => {
      const { kind, next, problem } = state;
      if (problem !== undefined && kind !== undefined) {
        await (next === undefined ? show(kind) : more());
      }
    },
    choose: ({ worktree, repository }) => {
      chosen.set(worktree.commonDir, repositoryName(repository));
    },
    dispose: () => {
      turn += 1;
      running.abort();
    },
  };
}
