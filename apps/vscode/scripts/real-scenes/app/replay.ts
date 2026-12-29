import type { LensDependencies } from '#vscode/extension/types/lensDependencies';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import {
  COMMANDS,
  CODE_LENS_COMMANDS,
  MENU_COMMANDS,
  FILE_COMMANDS,
  HOVER_COMMANDS,
  ROW_COMMANDS,
} from '#vscode/extension/constants/commands';
import { SCREENS } from '#vscode/extension/constants/screens';
import { TITLE_WIDTH } from '#vscode/extension/constants/settings';
import { framedImage } from '#vscode/tools/author-pictures/lib/draw/framedImage';
import { SAMPLE_IMAGE } from '../../preview/app/world/pictures';
import type { RealCase } from '../types/realCase';

const NOTHING = { dispose: () => undefined };

/**
 * Makes what the lenses stand on from what was recorded of one line, so that they draw it as they
 * would in the real repository. What was not recorded, such as the text of another commit, is empty.
 * @param now - The time of the recording, in Unix seconds.
 * @param webviewFolder - Holds the icon font of the side bar.
 */
export function replay(
  real: RealCase,
  now: number,
  webviewFolder: LensDependencies['webviewFolder'],
): LensDependencies {
  const { worktree, answer, commit, trace } = real;
  const pulls = fakePullRequests();
  // Every answer is there already.
  pulls.state.mayLookUp = false;
  if (trace !== undefined) {
    pulls.traces.set(commit, trace);
  }
  if (real.hasPicture) {
    // A picture of a person stays where it is; this one is drawn, and as large.
    pulls.pictures.set(commit, framedImage(SAMPLE_IMAGE));
  }
  const answered = async () => ({ ok: true, value: answer }) as const;
  const empty = async () => ({ ok: true, value: new Uint8Array() }) as const;
  const infos = new Map(real.infos);
  const named = new Map(real.named);
  return {
    actionCommands: {
      openCommit: COMMANDS.openCommit,
      copyCommitId: COMMANDS.copyCommitId,
      openCommitOnGithub: COMMANDS.openCommitOnGithub,
      showInGraph: COMMANDS.showCommitInGraph,
      previousChange: COMMANDS.openPreviousChange,
      fileHistory: COMMANDS.showFileHistory,
      showHoverView: HOVER_COMMANDS.showView,
    },
    authorsCommand: CODE_LENS_COMMANDS.showFunctionHistory,
    menuCommand: MENU_COMMANDS.show,
    screens: Object.values(SCREENS),
    pullCommands: {
      signIn: COMMANDS.signIn,
      lookUp: COMMANDS.lookUpPullRequest,
      openPull: COMMANDS.openPullRequest,
      reviewPull: ROW_COMMANDS.reviewLine,
    },
    openFileCommand: FILE_COMMANDS.openChangedFile,
    openHistoryCommand: FILE_COMMANDS.openHistoryChange,
    fetchHistoryCommand: FILE_COMMANDS.fetchHistory,
    readRepositoryUrls: async () => [],
    showInGraph: () => undefined,
    webviewFolder,
    pullRequests: pulls.pullRequests,
    hoverSettings: () => ({ showAuthorPicture: true }),
    usualLineRatio: 1.5,
    fileBlameStyle: () => 'bands',
    fileBlameTitleWidth: () => TITLE_WIDTH.usual,
    keepFileBlameStyle: () => undefined,
    turnWrapOff: async () => false,
    filesView: () => ({ isList: false, isCompact: true }),
    codeLensSettings: () => ({ enabled: true, form: 'recentChangeAndAuthors' }),
    history: {
      readFile: empty,
      readPatch: async () => ({
        ok: true,
        value: { text: '', truncated: false },
      }),
      list: async () => ({
        ok: true,
        value: { entries: [], truncated: false },
      }),
      readFiles: async () => ({ ok: true, value: { files: [], total: 0 } }),
      readBody: async () => ({ ok: true, value: real.message }),
      readLineDiff: async () => ({ ok: true, value: real.change }),
      readCommittedLines: async (_wt, { path, line, lastLine }) => ({
        ok: true,
        value: { path, line, lastLine },
      }),
      readLines: async () => ({
        ok: true,
        value: { entries: [], truncated: false },
      }),
      resolveCommitId: async (_wt, id) => ({ ok: true, value: named.get(id) }),
    },
    readUser: async () => ({ ok: true, value: {} }),
    checkGit: async () => ({ ok: true, value: '2.56.1' }),
    locator: {
      locate: async () => ({
        ok: true,
        value: { worktree, path: new TextEncoder().encode(real.path) },
      }),
      known: () => worktree,
      onKnown: () => NOTHING,
      forget: () => undefined,
    },
    readHead: async () => ({ ok: true, value: real.head }),
    readCutCommits: async () => new Set(),
    watch: () => ({ ...NOTHING, check: async () => undefined }),
    resetKeys: () => undefined,
    readFileMark: async () => undefined,
    readWriteTime: async () => undefined,
    isToBeCommitted: async () => false,
    maskEra: () => 0,
    engine: {
      ofCommit: {
        blameFile: answered,
        blameWithMarks: answered,
        fetchAndBlame: answered,
      },
      blameFile: answered,
      blameContents: answered,
      blameWithMarks: answered,
      recheck: async () => ({ ok: true, value: false }),
      fetchAndBlame: answered,
    },
    commits: {
      read: async (_wt, asked) => ({
        ok: true,
        value: new Map([...infos].filter(([one]) => asked.includes(one))),
      }),
    },
    nowSeconds: () => now,
    recheckDelayMs: 1000,
    log: () => undefined,
  };
}
