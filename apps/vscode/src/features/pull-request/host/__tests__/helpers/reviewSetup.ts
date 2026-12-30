import * as vscode from 'vscode';
import type { OpenedPull, PullFacts, PullList } from '@plumbline/tools/github';
import type {
  ChangedFile,
  CommentJudge,
  PullDiff,
} from '@plumbline/features/pull-request/diff';
import type { RepoWorktree } from '@plumbline/tools/repo';
import { createReviewer } from '../../lib/createReviewer';
import type { Filter } from '../../types/review';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import type { UnsentFiles } from '../../types/unsent';
import type { ToHost } from '../../types/toHost';
import type { ToPage } from '../../types/toPage';
import { fakeReviewPage } from './fakeReviewPage';

export const BASE = 'b'.repeat(40);
export const HEAD = 'a'.repeat(40);
export const WORKTREE: RepoWorktree = {
  root: '/repo',
  gitDir: '/repo/.git',
  commonDir: '/repo/.git',
  partialClone: false,
};
const placeOf = (remote: string, owner: string) => ({
  remote,
  repository: { host: 'github.com', kind: 'github', owner, repo: 'r' } as const,
});
export const UPSTREAM = placeOf('upstream', 'up');
export const ORIGIN = placeOf('origin', 'me');

export const FACTS: PullFacts = {
  number: 7,
  title: 'Work',
  state: 'open',
  base: { name: 'main', commit: BASE },
  head: HEAD,
  files: 2,
  additions: 3,
  deletions: 1,
};
export const changed = (
  path: string,
  extra: Partial<ChangedFile> = {},
): ChangedFile => ({
  status: 'modified',
  path,
  additions: 1,
  deletions: 1,
  oldMode: '100644',
  newMode: '100644',
  oldId: 'e'.repeat(40),
  newId: 'c'.repeat(40),
  ...extra,
});
export const diffOf = (
  files: readonly ChangedFile[],
  extra: Partial<PullDiff> = {},
): PullDiff => ({ facts: FACTS, base: BASE, files, ...extra });

const pull = (number: number) => ({
  ...{ number, title: `Title ${number}`, updatedAt: 0, author: 'ann' },
});
/** The numbers of the three lists. */
export const COUNTS = { requested: 1, mine: 2, all: 30 };
/** A page of a list with these numbers. */
export const pageOf = (numbers: readonly number[], next?: string) => ({
  ok: true as const,
  value: {
    ...{ pulls: numbers.map(pull), viewer: 'me' },
    ...(next === undefined ? {} : { next }),
  } as PullList,
});

/** What GitHub tells of a pull request that is opened. */
export const openedOf = (
  number: number,
  extra: Partial<OpenedPull> = {},
): OpenedPull => ({
  ...{ facts: { ...FACTS, number }, id: `PR_${number}`, viewer: 'me' },
  ...{ isMine: false, author: 'ann', branch: 'work', updatedAt: 0 },
  ...{ isFromFork: false, isBranchGone: false },
  ...{ commits: 1, bodyHtml: '<p>Hello</p>', missing: [] },
  ...{ viewed: new Map([['a.txt', 'viewed']]), threads: [] },
  ...{ decision: 'approved', checks: 'passed' },
  ...extra,
});

/** A judge of comments that can give no text without them. */
export const judgeOnly = (
  judge: CommentJudge['judge'],
): Pick<CommentJudge, 'judge' | 'judgeAll' | 'withoutComments'> => ({
  judge,
  judgeAll: (wt, _, files, signal) =>
    Promise.all(files.map((file) => judge(wt, file, signal))),
  withoutComments: async () => ({ kind: 'not-judged', why: 'unread' }),
});

/** The files of this machine, which several windows can have in common. */
export function memoryFiles(): UnsentFiles & {
  readonly kept: Map<string, unknown[]>;
} {
  const kept = new Map<string, unknown[]>();
  return {
    kept,
    read: async (owner) => kept.get(JSON.stringify(owner)) ?? [],
    append: async (owner, more) => {
      const key = JSON.stringify(owner);
      kept.set(key, [...(kept.get(key) ?? []), ...more]);
    },
    // No test lasts for a day.
    ...{
      removeOld: async () => undefined,
      removeAllOld: async () => undefined,
    },
  };
}

/** A reviewer over answers the test may replace, with what was asked in `asked`. */
export function reviewSetup(replaced: Partial<ReviewDependencies> = {}) {
  const asked: string[] = [];
  const files = memoryFiles();
  /** What the settings say, and whether the pull request is checked out. */
  const state: {
    filters: Filter[];
    isList: boolean;
    isHere: boolean | undefined;
  } = {
    filters: [{ name: 'Hide docs', exclude: ['*.md'] }],
    ...{ isList: false, isHere: false },
  };
  const deps: ReviewDependencies = {
    folder: () => vscode.Uri.file('/dist/webview'),
    signIn: async () => void asked.push('sign in'),
    currentWorktree: async () => ({ ok: true, value: WORKTREE }),
    worktrees: async () => [WORKTREE],
    readCandidates: async () => ({
      ok: true,
      value: {
        candidates: [UPSTREAM, ORIGIN],
        choice: { kind: 'chosen', ...UPSTREAM, sameAsOrigin: false },
      },
    }),
    readPullUrl: () => undefined,
    listPulls: async (kind, { owner }, after) => {
      const words = ['list', kind.whose, kind.state, owner, after ?? ''];
      asked.push(words.join(' ').trim());
      const { value } = pageOf([2, 1]);
      return { ok: true, value: { ...value, counts: COUNTS } };
    },
    pullMarks: async (_repository, numbers) => {
      asked.push(`marks ${numbers.join(' ')}`);
      return { ok: true, value: new Map([[2, { decision: 'approved' }]]) };
    },
    openedPull: async ({ owner }, number) => {
      asked.push(`open ${owner} ${number}`);
      return { ok: true, value: openedOf(number) };
    },
    morePull: async (_repository, number, next) => {
      asked.push(`more ${number} ${JSON.stringify(next)}`);
      return { ok: true, value: { viewed: new Map(), threads: [] } };
    },
    openWriting: () => Promise.reject(new Error('nothing is sent here')),
    mayWrite: () => true,
    openDiff: async ({ remote, number }, askFacts) => {
      asked.push(`diff ${remote} ${number}`);
      const facts = await askFacts();
      const files = [changed('a.txt'), changed('docs/b.md')];
      return facts.ok && facts.value
        ? { ok: true, value: diffOf(files, { facts: facts.value }) }
        : { ok: false, error: { kind: 'no-such-pull' } };
    },
    worktreeAt: async (root) => (root === WORKTREE.root ? WORKTREE : undefined),
    changesBetween: async () => ({ ok: true, value: [] }),
    changedLines: async () => ({ ok: true, value: [{ start: 1, end: 4 }] }),
    unsent: files,
    checkout: {
      ...{ read: async () => ({ ok: true, value: undefined }) },
      has: async () => state.isHere,
      ...{ watch: () => ({ dispose: () => undefined }) },
      go: () => Promise.reject(new Error('nothing is checked out here')),
      ...{ before: () => undefined, keepBefore: () => undefined },
    },
    listCommits: async () => ({
      ok: true,
      value: [{ id: HEAD, title: 'One', author: 'ann', authorTime: 5 }],
    }),
    commitFiles: async (_wt, commit) => {
      asked.push(`files ${commit[0]}`);
      const files = [changed('one.txt')];
      return { ok: true, value: { parent: BASE, files, total: 1 } };
    },
    visibleFiles: async (_wt, { files }, rules) => {
      asked.push(['filter', ...rules].join(' '));
      return {
        ok: true,
        value: files.filter(({ path }) => !rules.length || !/md$/.test(path)),
      };
    },
    filters: () => state.filters,
    filesView: () => ({ isList: state.isList, isCompact: true }),
    keepFilesView: (isList) => void asked.push(`list ${isList}`),
    nowSeconds: () => 3 * 86_400,
    ...replaced,
  };
  const page = fakeReviewPage();
  const reviewer = createReviewer(deps);
  /** What the page was told last of a kind. */
  const told = <K extends ToPage['kind']>(kind: K) =>
    page.posted.findLast(
      (one): one is Extract<ToPage, { kind: K }> => one.kind === kind,
    );
  return {
    ...{ asked, kept: files.kept, page, reviewer, state, told },
    press: (message: ToHost) => reviewer.hear(message),
    /** Lists every open one and reads a pull request of the list. */
    read: async (number = 2) => {
      page.open();
      page.say({ kind: 'ready' });
      await reviewer.hear({ kind: 'list', whose: 'all', state: 'open' });
      await reviewer.hear({ kind: 'start', number });
    },
    /** Marks files as the page does, which says which commit it shows. */
    tick: (isViewed: boolean, ...paths: string[]) => {
      const { files: shown } = reviewer.shown();
      const head = shown?.kind === 'files' ? shown.head : '';
      return reviewer.hear({ kind: 'tick', head, paths, isViewed });
    },
    /** The files that are shown, as `path` or `path (hidden)`. */
    files: () => {
      const { files: rows = [], hidden = [] } = told('files') ?? {};
      return rows.map(
        ({ path }, at) => `${path}${hidden.includes(at) ? ' (hidden)' : ''}`,
      );
    },
  };
}
