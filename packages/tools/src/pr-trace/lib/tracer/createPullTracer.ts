import type { CacheStore } from '#tools/cache-store';
import type { GitRunner, Sha } from '#tools/git';
import type { GithubClient, RemoteHosts } from '#tools/github';
import { createCommitMemory, type RepoWorktree } from '#tools/repo';
import { LOOKUP_DEPTH, LOOKUP_STATE } from '../../constants/traces';
import type { ReadMails } from '../../types/authorPicture';
import type { LookupDepth } from '../../types/lookupDepth';
import type { PullTrace } from '../../types/pullTrace';
import type { TraceRecord } from '../../types/traceRecord';
import { createPullsLookup } from '../lookup/createPullsLookup';
import { createPictureAsker } from '../pictures/createPictureAsker';
import { createPictures } from '../pictures/createPictures';
import { createReach } from '../reach/createReach';
import { createReferenceMemory } from '../reach/createReferenceMemory';
import { createLocalRules } from '../rules/createLocalRules';
import { createLimitAlarm } from './createLimitAlarm';
import { createPauses } from './createPauses';
import { createJobs } from './jobs/createJobs';
import { runJob } from './phases/runJob';
import type { TraceContext, TraceJob } from '../context/traceContext';
import { isAnswered } from '../records/isAnswered';
import { isNoneFresh } from '../records/isNoneFresh';
import { isResting } from '../records/isResting';
import { createRecords } from '../records/createRecords';
import { isFinal } from '../records/isFinal';
import { isDone } from '../records/isDone';
import { traceOf } from '../records/traceOf';
import { wantedDepths, type View } from './views/wantedDepths';

/** The id blame gives lines that are in no commit. */
const NO_COMMIT = /^0+$/;

/** What the tracer works with. */
export interface PullTracerOptions {
  readonly runner: GitRunner;
  readonly client: Pick<
    GithubClient,
    'pullsOfCommit' | 'pullsOfCommits' | 'pullsByNumber'
  >;
  readonly store: CacheStore;
  /** Reads the user's settings about hosts; call `forget` when they change. */
  readonly hosts: () => RemoteHosts;
  /**
   * Tells whether GitHub may be asked about commits a view shows. Without it only `ask` sends
   * something; call `forget` when it changes.
   */
  readonly mayAsk: () => boolean;
  /**
   * Gives what reads the mail addresses of authors, by which commits share a picture; nothing while the user wants no
   * pictures. The tracer reads them itself, so that no view has to think of it.
   */
  readonly mailReader: () => ReadMails | undefined;
  /** Gives the time in Unix seconds. */
  readonly nowSeconds: () => number;
  /** Called with a worktree whenever a trace of it may have changed, often in a row. */
  readonly onChange: (wt: RepoWorktree) => void;
  /** How many commits it remembers beside those in views and at work; those of a window without it. */
  readonly commitsKept?: number;
}

/** What a view tells beside its commits. */
export interface WatchDetails {
  /** Further commits, for which only stored answers are read. */
  readonly knownOnly?: readonly Sha[];
  /**
   * Whether it shows who made all of these, with a picture. For an author without one GitHub is asked about one commit then,
   * also about one of `knownOnly`.
   */
  readonly showsAuthors?: boolean;
}

/** Finds the pull requests of the commits on the screen, in the background. */
export interface PullTracer {
  /**
   * Says which commits a view shows now, in place of those it showed before.
   * @param view - Names the view, such as the editor.
   * @param commits - Full ids; ids of zeros are skipped.
   * @param details - What stays in memory only, as the commits do.
   */
  watch(
    view: string,
    wt: RepoWorktree,
    commits: readonly Sha[],
    details?: WatchDetails,
  ): void;
  /** Says that a view shows nothing any more. */
  unwatch(view: string): void;
  /**
   * Asks GitHub about one commit because the user wants it, whatever was found before. While
   * GitHub's limit is reached nothing is sent, and the trace tells when it ends.
   */
  ask(wt: RepoWorktree, commit: Sha): void;
  /**
   * Asks again about an open pull request whose page the user opened, unless nothing may be asked
   * by itself.
   */
  reopened(wt: RepoWorktree, commit: Sha): void;
  /**
   * Waits until nothing is looked up for these commits any more, so that `get` tells all that can be known now. The end of a
   * limit of GitHub and a later try are not waited for.
   * @returns A promise that never rejects; it is done at once for commits nobody asked about.
   */
  settled(wt: RepoWorktree, commits: readonly Sha[]): Promise<void>;
  /** Gives what is known now, or `undefined` for a commit nobody asked about. */
  get(wt: RepoWorktree, commit: Sha): PullTrace | undefined;
  /**
   * Gives the address of a picture of a commit's author, as known now; it asks for nothing.
   * @returns An `https` address of GitHub without a size, to which `?s=<pixels>` may be added,
   *   or `undefined` when there is none or the commit is on no GitHub remote.
   */
  picture(wt: RepoWorktree, commit: Sha): string | undefined;
  /**
   * Call it when references of the worktree, or where its history ends, may have changed. Only a change of the
   * remote-tracking ones, or of that end, makes commits be asked again.
   * @returns A promise that is done once the change was judged.
   */
  refsChanged(wt: RepoWorktree): Promise<void>;
  /** Forgets everything in memory: after a sign-in, a changed setting or a refresh of all. */
  forget(): void;
  /** Ends all work. */
  dispose(): void;
}

/** How a job starts. */
type Start = Partial<Pick<TraceJob, 'depth' | 'isForced' | 'isRepeat'>>;

/**
 * Creates the tracer (cards `prt-1`, `prt-6`, `prt-7`).
 * @param options - Its collaborators; it starts nothing until a view shows commits.
 */
export function createPullTracer(options: PullTracerOptions): PullTracer {
  const { runner, store, hosts, mayAsk, nowSeconds, onChange } = options;
  const views = new Map<string, View>();
  /** What a view shows or a job works on must not be lost. */
  const inUse = () => [
    ...[...views.values()].flatMap(({ wt, commits, knownOnly }) => [
      ...[
        { wt, commits },
        { wt, commits: knownOnly },
      ],
    ]),
    ...jobs.all(),
  ];
  const limit = options.commitsKept;
  const records = createRecords(
    onChange,
    createCommitMemory({
      limit,
      inUse: () =>
        inUse().map(({ commits, wt }) => ({ place: wt.gitDir, commits })),
    }),
  );
  const jobs = createJobs(records);
  const { mailReader } = options;
  const pictures = createPictures({
    ...{ records, store, mailReader, nowSeconds, onChange },
    mails: createCommitMemory({
      limit,
      inUse: () => inUse().map(({ commits }) => ({ place: '', commits })),
    }),
  });
  const context: TraceContext = {
    runner,
    store,
    hosts,
    mayAsk,
    nowSeconds,
    records,
    lookup: createPullsLookup(options.client),
    client: options.client,
    rules: createLocalRules(runner),
    reach: createReach(runner),
    references: createReferenceMemory(runner),
    pauses: createPauses(nowSeconds),
    pictures,
    defaultBranches: new Map(),
    asking: new Map(),
  };
  const start = (
    wt: RepoWorktree,
    commits: readonly Sha[],
    { depth = LOOKUP_DEPTH.github, isForced = false, isRepeat = false }: Start,
  ) => {
    if (commits.length === 0) {
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const unsent = new AbortController();
    let hasAsked = false;
    const update = (commit: Sha, change: Partial<TraceRecord>) => {
      if (!signal.aborted) {
        records.update(wt, commit, change);
        pictures.learn(wt, commit);
      }
    };
    const job = {
      wt,
      commits,
      depth,
      isForced,
      isRepeat,
      signal,
      stop: { signal, unsent: unsent.signal },
      onAsk: () => {
        hasAsked = true;
      },
      update,
      settle: (commit: Sha) => jobs.settle({ wt, signal }, commit),
      controller,
      unsent,
      mayHaveAsked: () => hasAsked,
    };
    jobs.add(job);
    // Only an answer of GitHub is waited for.
    const waiting = commits.filter(
      (commit) =>
        depth === LOOKUP_DEPTH.github &&
        (isForced || !isAnswered(records.get(wt, commit), nowSeconds())),
    );
    waiting.forEach((commit) => {
      const { github } = records.get(wt, commit);
      // An aged "no pull request" must not hide the local number (card prt-8).
      const isAged =
        !isForced &&
        github?.choice.kind === 'none' &&
        github.choice.certain &&
        !isNoneFresh(github.askedAt, nowSeconds());
      update(commit, {
        state: LOOKUP_STATE.lookingUp,
        limitedUntil: undefined,
        retryAt: undefined,
        ...(isAged ? { github: undefined } : {}),
      });
    });
    void runJob(context, job).finally(() => {
      const wasLeft = unsent.signal.aborted && !signal.aborted;
      jobs.end(job);
      limitAlarm.set();
      if (wasLeft) {
        // A commit that is shown again waited for the job, which may have left it out.
        schedule(wt);
      }
      void pictureAsker.look(isRepeat);
    });
  };
  const isOpen = (wt: RepoWorktree, commit: Sha, depth: LookupDepth) => {
    const record = records.get(wt, commit);
    const { choice, retryAt = 0 } = record;
    const isPaused =
      depth === LOOKUP_DEPTH.github &&
      record.isPlaced &&
      record.local !== undefined &&
      choice?.kind === 'chosen' &&
      context.pauses.find(choice.repository) !== undefined;
    const now = nowSeconds();
    return !isDone(record, depth, now) && !isResting(retryAt, now) && !isPaused;
  };
  const mayRepeat = (wt: RepoWorktree, commit: Sha) => {
    const { choice } = records.get(wt, commit);
    return (
      choice?.kind !== 'chosen' || context.pauses.mayRepeat(choice.repository)
    );
  };
  const schedule = (wt: RepoWorktree, isRepeat = false) => {
    const shown = [...views.values()].filter(
      (view) => view.wt.gitDir === wt.gitDir,
    );
    const { github, local, stored } = LOOKUP_DEPTH;
    const full = mayAsk() ? github : local;
    const wanted = wantedDepths(shown, full);
    jobs
      .of(wt)
      .filter((job) => !job.isForced)
      .filter((job) => !job.commits.some((commit) => wanted.has(commit)))
      .forEach(jobs.leave);
    for (const depth of [full, stored]) {
      const busy = new Set(
        jobs
          .of(wt)
          .filter((job) => job.depth >= depth)
          .flatMap((job) => job.commits),
      );
      const open = [...wanted]
        .filter(([, wish]) => wish === depth)
        .map(([commit]) => commit)
        .filter(
          (commit) =>
            !busy.has(commit) &&
            isOpen(wt, commit, depth) &&
            (!isRepeat || mayRepeat(wt, commit)),
        );
      start(wt, open, { depth, isRepeat });
    }
  };
  const shownWorktrees = () =>
    new Map([...views.values()].map(({ wt }) => [wt.gitDir, wt]));
  /** Has the shown commits asked again once a limit ends, as the trace says. */
  const limitAlarm = createLimitAlarm(context, () => {
    shownWorktrees().forEach((wt) => {
      schedule(wt, true);
      // A commit that is not asked again still showed the time.
      onChange(wt);
    });
    void pictureAsker.look(true);
  });
  const pictureAsker = createPictureAsker({
    ...{ context, client: options.client, onChange, onEnd: limitAlarm.set },
    shown: () =>
      [...views.values()]
        .filter(({ showsAuthors }) => showsAuthors)
        .map(({ commits, knownOnly, wt }) => ({
          ...{ wt, commits: [...new Set([...commits, ...knownOnly])] },
        })),
    lookedUp: () =>
      jobs.all().filter(({ depth }) => depth === LOOKUP_DEPTH.github),
  });
  const show = (view: string, shown?: View) => {
    const before = views.get(view);
    if (shown === undefined) {
      views.delete(view);
    } else {
      views.set(view, shown);
      schedule(shown.wt);
    }
    if (before !== undefined && before.wt.gitDir !== shown?.wt.gitDir) {
      schedule(before.wt);
    }
    pictureAsker.viewsChanged();
  };
  const committed = (commits: readonly Sha[]) =>
    new Set(commits.filter((commit) => !NO_COMMIT.test(commit)));
  const ask = (wt: RepoWorktree, commit: Sha) => {
    const isRunning = jobs
      .of(wt)
      .some((job) => job.isForced && job.commits.includes(commit));
    if (
      !isRunning &&
      !NO_COMMIT.test(commit) &&
      !isFinal(records.get(wt, commit))
    ) {
      start(wt, [commit], { isForced: true });
    }
  };
  /** Why a commit nobody asked about would not be looked up now either. */
  const restOf = ({ choice, github, state }: TraceRecord) =>
    mayAsk() &&
    state === undefined &&
    github === undefined &&
    choice?.kind === 'chosen'
      ? context.pauses.find(choice.repository)
      : undefined;
  return {
    watch: (view, wt, commits, details = {}) => {
      const { knownOnly = [], showsAuthors = false } = details;
      const shown = committed(commits);
      const listed = committed(knownOnly);
      show(view, { wt, commits: shown, knownOnly: listed, showsAuthors });
      // A commit that is known by now gets no job, and may have come from a view that lists stored answers alone.
      void pictures.prepare(wt, [...shown]);
      if (showsAuthors) {
        void pictureAsker.look();
      }
    },
    unwatch: (view) => show(view),
    reopened: (wt, commit) => {
      if (mayAsk() && records.get(wt, commit).github?.choice.kind === 'open') {
        ask(wt, commit);
      }
    },
    ask,
    settled: jobs.settled,
    get: (wt, commit) => {
      if (!records.has(wt, commit)) {
        return undefined;
      }
      const record = records.get(wt, commit);
      return traceOf({ ...record, ...restOf(record) }, nowSeconds());
    },
    picture: pictures.get,
    refsChanged: async (wt) => {
      const change = await context.references.findChange(wt);
      if (change === undefined) {
        return;
      }
      const running = jobs.of(wt);
      running.forEach(jobs.end);
      context.reach.forget(wt.commonDir);
      if (change === 'history') {
        context.rules.forget(wt);
      }
      records.outdateAll(wt, change);
      const asked = running.filter((job) => job.isForced);
      asked.forEach((job) => start(wt, job.commits, { isForced: true }));
      schedule(wt);
      // A push can bring commits to a remote whose numbers are all stored, so that no job begins at whose end it would look.
      void pictureAsker.look();
    },
    forget: () => {
      const seen = shownWorktrees();
      jobs.all().forEach(({ wt }) => seen.set(wt.gitDir, wt));
      jobs.all().forEach(jobs.end);
      records.clear();
      pictures.clear();
      pictureAsker.clear();
      context.pauses.clear();
      seen.forEach((wt) => {
        context.reach.forget(wt.commonDir);
        schedule(wt);
      });
    },
    dispose: () => {
      views.clear();
      jobs.all().forEach(jobs.end);
      pictureAsker.clear();
      context.pauses.clear();
      limitAlarm.set();
    },
  };
}
