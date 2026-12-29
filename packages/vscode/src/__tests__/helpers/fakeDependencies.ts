import { SCREENS } from '#vscode/extension/constants/screens';
import type {
  BlameAnswer,
  BlameEngine,
  BlameError,
  BlameGroup,
} from '@plumbline/core/tools/blame-engine';
import type { Result, Sha } from '@plumbline/core/tools/git';
import type { RepoChange, RepoWorktree } from '@plumbline/core/tools/repo';
import type { LensDependencies } from '#vscode/extension/types/lensDependencies';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';

/** A worktree at `/repo`; no git runs in these tests. */
export const WORKTREE: RepoWorktree = {
  root: '/repo',
  gitDir: '/repo/.git',
  commonDir: '/repo/.git',
  partialClone: false,
};

/** One engine call that a test answers by hand. */
export interface EngineCall {
  readonly kind: 'file' | 'commit' | 'marks' | 'recheck' | 'contents';
  /** The path, as text. */
  readonly path: string;
  /** The `HEAD` asked for; absent for unsaved text. */
  readonly head?: Sha;
  readonly signal: AbortSignal | undefined;
  /** Streams groups, for a `file` call. */
  readonly progress?: (
    groups: readonly BlameGroup[],
    lineCount: number,
  ) => void;
  /** Answers a `file`, `marks` or `contents` call. */
  answer(value: BlameAnswer): void;
  /** Answers one of those that there is no blame, for this reason. */
  fail(error: BlameError): void;
  /** Answers a `recheck` call. */
  rechecked(different: boolean): void;
}

/** An answer that gives every line to one commit. */
export function answerOf(
  commit: Sha,
  lineCount: number,
  source: BlameAnswer['source'] = 'git',
): BlameAnswer {
  return {
    blame: {
      lineCount,
      groups: [{ commit, origLine: 1, finalLine: 1, count: lineCount }],
    },
    source,
  };
}

/** The lens dependencies over a hand-answered engine and a `HEAD` the test moves. */
export function fakeDependencies(head: Sha): {
  deps: LensDependencies;
  /** Every engine call, in order. */
  calls: EngineCall[];
  /** The `HEAD` that `readHead` answers. */
  state: { head: Sha };
  /** Reports a change of the worktree's git folders. */
  change(kinds: Partial<RepoChange>): void;
} {
  const calls: EngineCall[] = [];
  const state = { head };
  let era = 0;
  const watchers = new Set<(change: RepoChange) => void>();
  const call =
    (kind: EngineCall['kind']) =>
    (
      path: Uint8Array,
      signal: AbortSignal | undefined,
      rest: Pick<EngineCall, 'head' | 'progress'>,
    ) => {
      let answer: EngineCall['answer'] = () => undefined;
      let fail: EngineCall['fail'] = () => undefined;
      let rechecked: EngineCall['rechecked'] = () => undefined;
      const table = new Promise<Result<BlameAnswer, BlameError>>((resolve) => {
        answer = (value) => resolve({ ok: true, value });
        fail = (error) => resolve({ ok: false, error });
      });
      const compared = new Promise<Result<boolean, BlameError>>((resolve) => {
        rechecked = (value) => resolve({ ok: true, value });
      });
      calls.push({
        kind,
        path: Buffer.from(path).toString(),
        signal,
        ...rest,
        answer,
        fail,
        rechecked,
      });
      return { table, compared };
    };
  const ofCommit: BlameEngine['ofCommit'] = {
    blameFile: (_wt, path, at, signal, progress) =>
      call('commit')(path, signal, {
        head: at,
        ...(progress === undefined ? {} : { progress }),
      }).table,
    blameWithMarks: (_wt, path, at, signal) =>
      call('marks')(path, signal, { head: at }).table,
    fetchAndBlame: (_wt, path, at, signal) =>
      call('commit')(path, signal, { head: at }).table,
  };
  const engine: BlameEngine = {
    ofCommit,
    blameFile: (_wt, path, at, signal, progress) =>
      call('file')(path, signal, {
        head: at,
        ...(progress === undefined ? {} : { progress }),
      }).table,
    blameWithMarks: (_wt, path, at, signal) =>
      call('marks')(path, signal, { head: at }).table,
    recheck: (_wt, path, at, signal) =>
      call('recheck')(path, signal, { head: at }).compared,
    blameContents: (_wt, path, _contents, signal) =>
      call('contents')(path, signal, {}).table,
    fetchAndBlame: (_wt, path, at, signal) =>
      call('file')(path, signal, { head: at }).table,
  };
  const unread = async () => {
    throw new Error('not modelled');
  };
  const deps: LensDependencies = {
    hoverSettings: () => ({ showAuthorPicture: true }),
    usualLineRatio: 1.5,
    actionCommands: {
      openCommit: 'open',
      showHoverView: 'view',
      copyCommitId: 'copy-id',
      openCommitOnGithub: 'github',
      showInGraph: 'graph',
      previousChange: 'previous',
      fileHistory: 'history',
    },
    authorsCommand: 'authors',
    menuCommand: 'menu',
    keepFileBlameStyle: () => undefined,
    turnWrapOff: async () => true,
    screens: Object.entries(SCREENS).map(([command, one]) => ({
      ...one,
      command,
    })),
    openFileCommand: 'changed-file',
    openHistoryCommand: 'history-change',
    fetchHistoryCommand: 'history-rest',
    readRepositoryUrls: async () => [],
    showInGraph: () => undefined,
    webviewFolder: {} as LensDependencies['webviewFolder'],
    pullRequests: fakePullRequests().pullRequests,
    pullCommands: {
      signIn: 'signIn',
      lookUp: 'lookUp',
      openPull: 'openPull',
      reviewPull: 'reviewPull',
    },
    fileBlameStyle: () => 'bands',
    fileBlameTitleWidth: () => 28,
    filesView: () => ({ isList: false, isCompact: true }),
    codeLensSettings: () => ({ enabled: false, form: 'recentChange' }),
    history: {
      readFile: unread,
      readPatch: unread,
      readFiles: async () => ({ ok: true, value: { files: [], total: 0 } }),
      list: unread,
      readBody: async () => ({ ok: true, value: '' }),
      readLineDiff: async () => ({ ok: true, value: undefined }),
      readLines: unread,
      readCommittedLines: unread,
      resolveCommitId: async () => ({ ok: true, value: undefined }),
    },
    readUser: async () => ({ ok: true, value: {} }),
    checkGit: async () => ({ ok: true, value: '2.56.1' }),
    locator: {
      locate: async (file) => ({
        ok: true,
        value: {
          worktree: WORKTREE,
          path: Uint8Array.from(Buffer.from(file.replace('/repo/', ''))),
        },
      }),
      known: () => WORKTREE,
      onKnown: () => ({ dispose: () => undefined }),
      forget: () => undefined,
    },
    readHead: async () => ({ ok: true, value: state.head }),
    readCutCommits: async () => new Set(),
    watch: (_wt, listener) => {
      watchers.add(listener);
      return {
        check: () => undefined,
        dispose: () => watchers.delete(listener),
      };
    },
    resetKeys: () => {
      era += 1;
    },
    maskEra: () => era,
    readFileMark: async () => 'as it was',
    readWriteTime: async () => 1_800_000_000 - 600,
    isToBeCommitted: async () => false,
    engine,
    commits: {
      read: async (_wt, commits) => ({
        ok: true,
        value: new Map(
          commits.map((commit) => [
            commit,
            {
              authorName: 'Ann',
              authorMail: 'ann@example.invalid',
              authorTime: 1_800_000_000,
              summary: commit.slice(0, 4),
            },
          ]),
        ),
      }),
    },
    nowSeconds: () => 1_800_000_000,
    recheckDelayMs: 1000,
    log: () => undefined,
  };
  return {
    deps,
    calls,
    state,
    change: (kinds) => {
      const change: RepoChange = {
        head: false,
        refs: false,
        shallow: false,
        grafts: false,
        gone: false,
        stopped: false,
        ...kinds,
      };
      for (const watcher of [...watchers]) {
        watcher(change);
      }
    },
  };
}
