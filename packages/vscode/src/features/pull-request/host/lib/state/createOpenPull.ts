import type { Result } from '@plumbline/core/tools/git';
import type {
  OpenedPull,
  PullFacts,
  PullNext,
} from '@plumbline/core/tools/github';
import { KEPT } from '../../constants/kept';
import { REVIEW_TEXT } from '../../constants/presentation';
import { SENT_STAYS_SECONDS } from '../../constants/sending';
import type { KnownPull, OpenState, Place, Problem } from '../../types/review';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import { justSent } from '../comments/justSent';
import { withoutTwice } from '../comments/withoutTwice';
import { keepLast } from '../keepLast';
import { attempt } from './attempt';
import { createCommitFiles } from './createCommitFiles';
import { gitProblem } from './gitProblem';
import { githubProblem } from './githubProblem';
import { judgeFilters } from './judgeFilters';
import { pullName } from './pullName';
import { pullProblem } from './pullProblem';
import { createPagesAhead } from './pages/createPagesAhead';
import { withPage } from './pages/withPage';
import { tellUser } from '../tellUser';
import type { OwnWork } from '../unsent/createOwnWork';

/** The pull request that is shown and what the user does with it. */
export interface OpenPull {
  state(): OpenState | undefined;
  /** The names of the filters that are on. */
  filtersOn(): ReadonlySet<string>;
  /**
   * Ends the work for the one before and shows another. What the window knows of it is there at once, and GitHub is
   * asked behind it.
   */
  open(place: Place, number: number): Promise<void>;
  /** Fetches and compares its commits, once it is known which these are. It asks nothing that was answered before. */
  start(): Promise<void>;
  /** Asks for it again. */
  renew(): Promise<void>;
  /** Does again what failed. */
  retry(): Promise<void>;
  close(): void;
  /** Shows the files of a commit, or of all changes for an empty id. It asks GitHub for nothing. */
  pick(of: string): Promise<void>;
  setFilter(name: string, isOn: boolean): Promise<void>;
  /** Applies the filters again, as after a change of the settings. */
  filter(): Promise<void>;
  /** Changes what the window knows of a pull request, shown or not, as after something was written to it. */
  learn(
    pull: Pick<OpenState, 'number' | 'place'>,
    change: (opened: OpenedPull) => OpenedPull,
  ): void;
}

/** Tells whether two answers propose the same changes. */
const isSameDiff = (one: PullFacts, other: PullFacts) =>
  one.head === other.head && one.base.name === other.base.name;

/**
 * Joins an answer with what was known: files and conversations whose pages are not read again yet stay as they were, and so
 * does what was just sent.
 * @param at - The time in Unix seconds.
 */
const renewed = (
  before: OpenedPull | undefined,
  now: OpenedPull,
  at: number,
): KnownPull => {
  if (before === undefined || !isSameDiff(before.facts, now.facts)) {
    return { opened: now, arriving: undefined };
  }
  const viewed = new Map([...before.viewed, ...now.viewed]);
  const sent = justSent(before.threads, at);
  const threads = withoutTwice([...now.threads, ...sent]);
  return now.next?.threads === undefined
    ? { opened: { ...now, viewed, threads }, arriving: undefined }
    : {
        opened: { ...now, viewed, threads: before.threads },
        arriving: threads,
      };
};

/**
 * Creates the state of the pull request that is shown.
 * @param work - Tells which commits are to be read, for the comments of the user belong to some.
 * @param changed - Called after every change of the state.
 * @param isWritten - Tells by its name whether something is being sent to a pull request, which can be another one than is shown.
 */
export function createOpenPull(
  deps: Pick<
    ReviewDependencies,
    | 'comments'
    | 'commitFiles'
    | 'filters'
    | 'listCommits'
    | 'morePull'
    | 'nowSeconds'
    | 'openDiff'
    | 'openedPull'
    | 'visibleFiles'
  >,
  work: Pick<OwnWork, 'headOf' | 'read'>,
  changed: () => void,
  isWritten: (name: string) => boolean,
): OpenPull {
  let state: OpenState | undefined;
  /** Ends what was begun for the pull request before. */
  let running = new AbortController();
  let filtering = new AbortController();
  let isStarted = false;
  let loading: Promise<void> | undefined;
  /** How often something was learned of what was sent. */
  let learned = 0;
  const on = new Set<string>();
  const findComparison = createCommitFiles(deps);
  const pagesAhead = createPagesAhead();
  /** What was read in this window, by worktree, repository and number. */
  const known = new Map<string, KnownPull>();
  /** When something was last sent to a pull request, in Unix seconds, by the same names. */
  const sentAt = new Map<string, number>();
  /** A clock that was set back since does not make it last longer. */
  const isJustSent = (at: number | undefined) =>
    at !== undefined && Math.abs(deps.nowSeconds() - at) < SENT_STAYS_SECONDS;
  /**
   * Remembers it. An answer of GitHub can lack what was just sent, which only this window knows: a pull request stays for as
   * long as that can be. The one that is shown is always among the last ones.
   */
  const remember = (name: string, pull: KnownPull) =>
    keepLast(
      ...([known, name, pull, KEPT.pulls] as const),
      (other) => isWritten(other) || isJustSent(sentAt.get(other)),
    );
  const update = (more: Partial<OpenState>) => {
    if (state !== undefined) {
      state = { ...state, ...more };
      changed();
    }
  };
  /** Shows it and remembers it for the window. */
  const keep = (more: KnownPull) => {
    if (state !== undefined) {
      const key = pullName(state);
      remember(key, { ...known.get(key), ...more });
      update(more);
    }
  };
  const fail = (what: keyof OpenState['problems'], problem: Problem) =>
    update({ problems: { ...state?.problems, [what]: problem } });
  const judge = async () => {
    filtering.abort();
    filtering = new AbortController();
    const { signal } = filtering;
    const { diff, of = '', place } = state ?? {};
    if (diff === undefined || place === undefined) {
      return;
    }
    const found = await findComparison(place.worktree, diff, of, signal);
    if (found === undefined || signal.aborted) {
      return;
    }
    if ('problem' in found) {
      fail('files', found.problem);
      return;
    }
    const judged = await judgeFilters(deps, place, found, on, signal);
    if (judged !== undefined && !signal.aborted) {
      update({ judged });
    }
  };
  const readCommits = async (
    { worktree }: Place,
    base: string,
    head: string,
    signal: AbortSignal,
  ) => {
    const listed = await attempt(() =>
      deps.listCommits(worktree, base, head, signal),
    );
    if (signal.aborted) {
      return;
    }
    if (!listed.ok) {
      fail('commits', gitProblem(listed.error));
      return;
    }
    keep({ commits: listed.value });
    const { of = '' } = state ?? {};
    // The commit whose files are shown can be gone from the pull request.
    if (of !== '' && !listed.value.some(({ id }) => id === of)) {
      update({ of: '' });
      await judge();
    }
  };
  /** Asks GitHub, and again when something was sent since: the answer can be from before that, and would take it back. */
  const askNow = async <T>(
    ask: () => Promise<T>,
    signal: AbortSignal,
  ): Promise<T> => {
    let before: number;
    let answer: T;
    do {
      before = learned;
      answer = await ask();
    } while (before !== learned && !signal.aborted);
    return answer;
  };
  /**
   * Asks for the pull request and takes the answer in, after what waits on this machine is read again: that is judged by the
   * answer. When something was sent before both are there, all of it is done again.
   */
  const askOpened = async <E>(
    place: Place,
    ask: () => Promise<Result<OpenedPull | undefined, E>>,
    signal: AbortSignal,
  ): Promise<Result<OpenedPull | undefined, E>> => {
    for (;;) {
      const before = learned;
      const answer = await ask();
      const opened = answer.ok && !signal.aborted ? answer.value : undefined;
      const isKnown =
        opened === undefined ||
        (await work.read(place, opened).then(
          () => true,
          () => false,
        ));
      if (signal.aborted) {
        return answer;
      }
      // Nothing may come between this look and the taking in.
      if (before === learned) {
        if (!isKnown) {
          tellUser(REVIEW_TEXT.unsentNotRead);
        }
        if (opened !== undefined) {
          keep(renewed(state?.opened, opened, deps.nowSeconds()));
        }
        return answer;
      }
    }
  };
  const readDiff = async (
    { commits, diff, judged, number, place }: OpenState,
    facts: PullFacts,
    signal: AbortSignal,
  ) => {
    const { remote, repository, worktree: wt } = place;
    if (diff !== undefined && isSameDiff(diff.facts, facts)) {
      const { head } = diff.facts;
      await Promise.all([
        judged ?? judge(),
        commits ?? readCommits(place, diff.base, head, signal),
      ]);
      return;
    }
    let isFirst = true;
    const askFacts = async () => {
      if (isFirst) {
        isFirst = false;
        return { ok: true, value: facts } as const;
      }
      const again = await askOpened(
        place,
        () => deps.openedPull(repository, number, signal),
        signal,
      );
      if (!again.ok || again.value === undefined) {
        return again.ok ? ({ ok: true, value: undefined } as const) : again;
      }
      const now = factsToRead(again.value, state ?? { place });
      return { ok: true, value: now } as const;
    };
    const read = await attempt(() =>
      deps.openDiff({ wt, remote, repository, number }, askFacts, signal),
    );
    if (signal.aborted) {
      return;
    }
    if (read.ok) {
      const { base, facts: compared } = read.value;
      keep({ diff: read.value });
      await Promise.all([
        judge(),
        readCommits(place, base, compared.head, signal),
      ]);
    } else if (read.error.kind !== 'cancelled') {
      const { host } = repository;
      fail('files', pullProblem(read.error, host, deps.nowSeconds()));
    }
  };
  /** Reads the files and conversations that had no room in the answer, and joins them one step after the other. */
  const readPages = async (open: OpenState, signal: AbortSignal) => {
    const { number, place } = open;
    const { repository } = place;
    const askAhead = (from: PullNext, until: AbortSignal) =>
      attempt(() => deps.morePull(repository, number, from, until));
    const questions = {
      ...{ askAhead, sent: () => learned },
      ask: (from: PullNext) => askNow(() => askAhead(from, signal), signal),
    };
    const begin = (head = '') =>
      pagesAhead.walk(pullName(open), head, questions, signal);
    let pages = begin(state?.opened?.facts.head);
    let next = state?.opened?.next;
    while (next !== undefined) {
      const from = next;
      const more = await pages.next(from);
      if (signal.aborted || state?.opened === undefined) {
        return;
      }
      if (!more.ok) {
        const now = deps.nowSeconds();
        fail('pages', githubProblem(more.error, repository.host, now));
        return;
      }
      if (state.opened.next === from) {
        keep(withPage(state.opened, state.arriving, more.value));
      } else {
        // Another answer has come, whose pages begin anew.
        pages.end();
        pages = begin(state.opened.facts.head);
      }
      ({ next } = state.opened);
    }
  };
  /** The facts of the commits that are to be read. */
  const factsToRead = (
    opened: OpenedPull,
    { place }: Pick<OpenState, 'place'>,
  ) => ({
    ...opened.facts,
    head: work.headOf(place, opened),
  });
  const loadAll = async (signal: AbortSignal) => {
    let isOld = true;
    while (state?.opened !== undefined && isOld) {
      const facts = factsToRead(state.opened, state);
      await Promise.all([
        readDiff(state, facts, signal),
        readPages(state, signal),
      ]);
      if (signal.aborted) {
        return;
      }
      // The answer that was asked for behind it can have come meanwhile.
      const { opened, problems } = state;
      const hasPages = opened.next !== undefined && !problems.pages;
      isOld = hasPages || !isSameDiff(factsToRead(opened, state), facts);
    }
    loading = undefined;
  };
  /** Reads what is missing, once at a time. */
  const load = async (signal: AbortSignal) => {
    if (state?.opened !== undefined) {
      loading ??= loadAll(signal);
      await loading;
    }
  };
  const ask = async (signal: AbortSignal) => {
    if (state === undefined) {
      return;
    }
    const { number, place } = state;
    const { repository } = place;
    const answer = await askOpened(
      place,
      () => attempt(() => deps.openedPull(repository, number, signal)),
      signal,
    );
    if (signal.aborted) {
      return;
    }
    if (!answer.ok) {
      const now = deps.nowSeconds();
      fail('opening', githubProblem(answer.error, repository.host, now));
    } else if (answer.value === undefined) {
      fail('opening', { kind: 'no-such-pull' });
    } else if (isStarted) {
      await load(signal);
    }
    if (!signal.aborted) {
      update({ isRenewing: false });
    }
  };
  const begin = () => {
    running.abort();
    running = new AbortController();
    loading = undefined;
    return running.signal;
  };
  const renew = async () => {
    if (state !== undefined) {
      const signal = begin();
      update({ isRenewing: state.opened !== undefined, problems: {} });
      await ask(signal);
    }
  };
  return {
    state: () => state,
    filtersOn: () => on,
    renew,
    filter: async () => {
      const { judged } = state ?? {};
      if (judged !== undefined) {
        update({ judged: { ...judged, applied: new Map() } });
        await judge();
      }
    },
    learn: (one, change) => {
      const key = pullName(one);
      const before = known.get(key);
      if (before?.opened !== undefined) {
        learned += 1;
        keepLast(
          ...([sentAt, key, deps.nowSeconds(), KEPT.pulls] as const),
          (_, at) => isJustSent(at),
        );
        const opened = change(before.opened);
        const { arriving } = before;
        // A new answer whose pages still come may lack what was sent as well.
        const more = {
          opened,
          arriving:
            arriving && change({ ...before.opened, threads: arriving }).threads,
        };
        remember(key, { ...before, ...more });
        if (state !== undefined && pullName(state) === key) {
          update(more);
        }
      }
    },
    open: async (place, number) => {
      const signal = begin();
      filtering.abort();
      isStarted = false;
      const name = pullName({ place, number });
      const before = known.get(name);
      state = {
        ...{ ...before, place, number, of: '', problems: {} },
        isRenewing: before?.opened !== undefined,
      };
      if (before !== undefined) {
        remember(name, before);
      }
      changed();
      await ask(signal);
    },
    start: async () => {
      isStarted = true;
      await load(running.signal);
    },
    retry: async () => {
      const { diff, problems } = state ?? {};
      if (problems?.opening !== undefined) {
        await renew();
      } else if (problems?.files || problems?.commits || problems?.pages) {
        const { signal } = running;
        update({ problems: {} });
        // What is still being read does not do again what has failed in it.
        await loading;
        if (signal.aborted) {
          return;
        }
        await Promise.all([
          load(signal),
          ...(problems.files && diff ? [judge()] : []),
        ]);
      }
    },
    close: () => {
      begin();
      filtering.abort();
      state = undefined;
      changed();
    },
    pick: async (of) => {
      const isOne = state?.commits?.some(({ id }) => id === of);
      if (state !== undefined && (of === '' || isOne)) {
        const problems = { ...state.problems, files: undefined };
        // A comparison that failed is another matter than the files of a commit.
        update({ of, ...(state.diff && { problems }) });
        await judge();
      }
    },
    setFilter: async (name, isOn) => {
      if (on.has(name) === isOn) {
        return;
      }
      if (isOn) {
        on.add(name);
      } else {
        on.delete(name);
      }
      changed();
      await judge();
    },
  };
}
