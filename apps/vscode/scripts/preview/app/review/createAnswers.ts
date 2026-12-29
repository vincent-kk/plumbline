import type * as vscode from 'vscode';
import type { ReviewDependencies } from '#vscode/features/pull-request/host/types/reviewDependencies';
import { REVIEW_STYLE } from '#vscode/features/pull-request/view';
import { readPullUrl } from '@plumbline/core/tools/github';
import { tellNotHere } from '../tellNotHere';
import { NOW } from '../world/cast';
import { changedFileOf } from './answers/changedFileOf';
import { commentsOf } from './answers/commentsOf';
import { commitsOf } from './answers/commitsOf';
import { diffOf } from './answers/diffOf';
import { isExcluded } from './answers/isExcluded';
import { openedOf } from './answers/openedOf';
import { summaryOf } from './answers/summaryOf';
import { FILTERS } from './filters';
import { createCheckout } from './answers/createCheckout';
import { createMemory } from './answers/createMemory';
import { keptBefore } from './answers/keptBefore';
import { createWriting } from './answers/createWriting';
import { movedOf } from './answers/movedOf';
import { parentOf } from './data/ids';
import { PICTURED_DOORS } from './data/picturedDoors';
import type { MadeUpPull } from './madeUpPull';
import { LARGEST, PULLS, USER } from './pulls';
import type { ReviewCase } from './reviewCase';

/** How long GitHub and git take, so that a person sees what is shown meanwhile. */
const WAIT_MS = 600;
const WORKTREE = {
  ...{ root: '/', gitDir: '/.git', commonDir: '/.git', partialClone: false },
};
const placeOf = (remote: string, owner: keyof typeof PULLS) => ({
  remote,
  repository: {
    ...{ host: 'github.com', kind: 'github' as const, owner, repo: 'plumb' },
  },
});
const HOUSE = placeOf('origin', 'house');
const FORK = placeOf('fork', 'ann-example');
/** Enough rows for a list that scrolls, and fewer than there are of the merged ones. */
const PAGE = 9;
const NO_ANSWER = {
  ok: false,
  error: { kind: 'failed', reason: 'HTTP 503' },
} as const;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const never = () => new Promise<never>(() => undefined);
const isOwner = (owner: string): owner is keyof typeof PULLS => owner in PULLS;

/** What the product's reviewer stands on in a scene. */
export interface Answers {
  readonly deps: ReviewDependencies;
  /** Is told once the user has chosen how files are shown. */
  onFilesView(tell: () => void): void;
  /** From now on GitHub answers as after a while. */
  refresh(): void;
  /** From now on each answer takes a while. */
  slowDown(): void;
  /** Lets a review arrive that is sent with `when-told`. */
  takeReview(): void;
}

/** Makes up what git and GitHub answer to the reviewer. */
export function createAnswers(asked: ReviewCase, folder: vscode.Uri): Answers {
  const { fetching, hasFork, hasLargest, isPictured } = asked;
  const { hasNoMarks, isCutShort, isOlderServer, listing, pull } = asked;
  const { commitsLast, refreshed, sending } = asked;
  let now = NOW;
  let isRefreshed = false;
  /** Somebody has pushed another commit. */
  let isMoved = false;
  let waitMs = 0;
  /** The pull request that was asked for last, whose files are on the screen. */
  let opened: MadeUpPull | undefined;
  /** The head that was read first, to which a comment from before belongs. */
  let firstHead = '';
  const wait = () => pause(waitMs);
  const taken = Promise.withResolvers<void>();
  let filesView = { isList: false, isCompact: true };
  let tellFilesView = () => {};
  const pullsOf = (owner: string) => [
    ...(hasLargest ? [LARGEST] : []),
    ...(isPictured ? [PICTURED_DOORS] : []),
    ...(isOwner(owner) ? PULLS[owner] : []),
  ];
  const pullOf = (owner: string, number: number) =>
    pullsOf(owner).find((one) => one.number === number);
  const deps: ReviewDependencies = {
    folder: () => folder,
    style: REVIEW_STYLE,
    signIn: async () => tellNotHere('signs in to GitHub'),
    currentWorktree: async () => ({ ok: true, value: WORKTREE }),
    worktrees: async () => [WORKTREE],
    readCandidates: async () => ({
      ok: true,
      value: {
        candidates: hasFork ? [HOUSE, FORK] : [HOUSE],
        choice: { kind: 'chosen', ...HOUSE, sameAsOrigin: true },
      },
    }),
    readPullUrl: (text) =>
      readPullUrl(text, { enterpriseHosts: [], sshHostAliases: {} }),
    listPulls: async ({ state, whose }, { owner }, after) => {
      await (listing === 'never-ends' ? never() : wait());
      if (listing === 'needs-sign-in') {
        return { ok: false, error: { kind: 'auth-required' } };
      }
      const all = pullsOf(owner).filter((one) => one.state === state);
      const lists = {
        requested: all.filter(({ isRequested }) => isRequested),
        ...{ mine: all.filter(({ isMine }) => isMine), all },
      };
      const from = Number(after ?? 0);
      const pulls = lists[whose].slice(from, from + PAGE);
      const hasNext = from + PAGE < lists[whose].length;
      return {
        ok: true,
        value: {
          ...{ pulls: pulls.map((one) => summaryOf(one, NOW)), viewer: USER },
          counts: {
            requested: lists.requested.length,
            ...{ mine: lists.mine.length, all: all.length },
          },
          ...(hasNext && { next: String(from + PAGE) }),
        },
      };
    },
    pullMarks: async ({ owner }, numbers) => {
      await wait();
      if (hasNoMarks) {
        return NO_ANSWER;
      }
      const marks = numbers.map(
        (number) => [number, pullOf(owner, number)?.review ?? {}] as const,
      );
      return { ok: true, value: new Map(marks) };
    },
    openedPull: async ({ owner }, number) => {
      await wait();
      if (isRefreshed && refreshed === 'no-answer') {
        return NO_ANSWER;
      }
      const found = pullOf(owner, number);
      opened = found && isMoved ? movedOf(found) : found;
      if (opened === undefined) {
        return { ok: true, value: undefined };
      }
      firstHead ||= opened.head;
      const value = openedOf(opened, NOW);
      const { viewed } = value;
      const known = [...viewed].slice(0, viewed.size / 2);
      return {
        ok: true,
        value: {
          ...value,
          ...(isOlderServer && {
            ...{ missing: ['viewed' as const], viewed: new Map() },
          }),
          ...(isCutShort && { viewed: new Map(known), next: { files: 'a' } }),
        },
      };
    },
    morePull: async () => {
      await wait();
      return NO_ANSWER;
    },
    openWriting: async ({ owner }, number) => {
      await (sending === 'never-ends' ? never() : wait());
      isMoved ||= sending === 'new-commits';
      const found = pullOf(owner, number);
      if (found === undefined) {
        return { ok: true, value: undefined };
      }
      const { head } = isMoved ? movedOf(found) : found;
      const arrive = sending === 'when-told' ? () => taken.promise : wait;
      return createWriting(sending, { head, viewer: USER }, arrive);
    },
    mayWrite: () => true,
    openDiff: async () => {
      await (fetching === 'never-ends' ? never() : wait());
      return fetching === 'fails' || opened === undefined
        ? { ok: false, error: { kind: 'fetch-failed' } }
        : { ok: true, value: diffOf(opened) };
    },
    worktreeAt: async () => WORKTREE,
    changesBetween: async () => {
      await wait();
      return { ok: true, value: opened ? diffOf(opened).files : [] };
    },
    changedLines: async () => ({
      ok: true,
      value: [{ start: 0, end: Infinity }],
    }),
    unsent: createMemory((number) =>
      number === pull ? keptBefore(asked, firstHead, NOW) : [],
    ),
    listCommits: async () => {
      await (commitsLast && pause(2 * WAIT_MS));
      const value = commitsOf(opened ?? { commits: [] }, NOW);
      return { ok: true, value };
    },
    commitFiles: async (_wt, commit) => {
      await wait();
      const made = opened?.commits.find(({ id }) => id === commit)?.files ?? [];
      const files = made.map(changedFileOf);
      const parent = parentOf(commit);
      return { ok: true, value: { files, parent, total: files.length } };
    },
    visibleFiles: async (_wt, { files }, rules) => ({
      ok: true,
      value: files.filter(({ path }) => !isExcluded(path, rules)),
    }),
    comments: commentsOf((path) =>
      opened?.files.find((one) => one.path === path),
    ),
    checkout: createCheckout(asked, wait),
    filters: () => FILTERS,
    filesView: () => filesView,
    keepFilesView: (isList) => {
      filesView = { ...filesView, isList };
      tellFilesView();
    },
    // Each question is a second later while git goes on, or a press that stops it would pass for the second of a double click.
    nowSeconds: () => (asked.switching === 'never-ends' ? ++now : NOW),
  };
  return {
    deps,
    onFilesView: (tell) => {
      tellFilesView = tell;
    },
    refresh: () => {
      isRefreshed = true;
      isMoved = refreshed === 'new-commits';
    },
    slowDown: () => {
      waitMs = WAIT_MS;
    },
    takeReview: taken.resolve,
  };
}
