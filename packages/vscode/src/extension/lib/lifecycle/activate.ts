import * as os from 'node:os';
import * as vscode from 'vscode';
import {
  createCommitInfoReader,
  createBlameEngine,
  isToBeCommitted,
  readWriteTime,
} from '@plumbline/core/tools/blame-engine';
import {
  openCacheStore,
  resolveCacheFolder,
} from '@plumbline/core/tools/cache-store';
import { createGitRunner, createGitWriter } from '@plumbline/core/tools/git';
import { readCandidates, repositoryUrl } from '@plumbline/core/tools/github';
import { createKeyMemory } from '@plumbline/core/tools/key-memory';
import { systemKind, usualLineRatio } from '@plumbline/core/tools/platform';
import { createLenses } from '../lenses/createLenses';
import {
  FILES_VIEW_MODE,
  type FilesViewMode,
  SETTING_KEY,
  SETTINGS_SECTION,
  WATCHED_SETTINGS,
} from '../../constants/settings';
import { createGraphActions } from '@plumbline/core/features/graph/actions';
import { REVIEW_STYLE } from '#vscode/features/pull-request';
import {
  createChangeGate,
  createRepoLocator,
  readCutCommits,
  readFileMark,
  readHead,
  readUser,
} from '@plumbline/core/tools/repo';
import {
  COMMANDS,
  CODE_LENS_COMMANDS,
  MENU_COMMANDS,
  FILE_COMMANDS,
  HOVER_COMMANDS,
  REVIEW_COMMENT_COMMANDS,
  ROW_COMMANDS,
} from '../../constants/commands';
import { SCREENS } from '../../constants/screens';
import { createMessageWriter } from '../commit-message/createMessageWriter';
import { modelOf } from '../commit-message/modelOf';
import { openGit } from '../commit-message/openGit';
import { answeringCommands } from '../commands/answeringCommands';
import { lensCommands } from '../commands/lensCommands';
import { readPullPage } from '../commands/readPullPage';
import { registerOptimizeCommand } from '../commands/registerOptimizeCommand';
import { createGraph } from '../graph/createGraph';
import { createGraphItem } from '../graph/createGraphItem';
import { hasRepository } from '../graph/hasRepository';
import { createRepositories } from '../graph/createRepositories';
import { createPullRequests } from '../github/createPullRequests';
import { createReview } from '../review/createReview';
import { formatFaultRecord } from '../logging/formatFaultRecord';
import { formatModelRecord } from '../logging/formatModelRecord';
import { formatProviderRecord } from '../logging/formatProviderRecord';
import { formatWithheldRecord } from '../logging/formatWithheldRecord';
import { formatRequestRecord } from '../logging/formatRequestRecord';
import { formatRunRecord } from '../logging/formatRunRecord';
import { formatWriteRecord } from '../logging/formatWriteRecord';
import { createCheckout } from '../review/createCheckout';
import { concernsGithub } from '../settings/concernsGithub';
import { keepChoice } from '../settings/keepChoice';
import { keepHeatmapStyle } from '../settings/keepHeatmapStyle';
import { turnWrapOff } from '../settings/turnWrapOff';
import { readGithubSettings } from '../settings/readGithubSettings';
import { readSettings } from '../settings/readSettings';
import { paceStream } from '../testing/paceStream';
import { registerTestCommands } from '../testing/registerTestCommands';
import { setWorkToEnd } from './workToEnd';
import type { StreamPace } from '../testing/utils/pacedChunks';
import {
  listFileHistory,
  readCommitBody,
  readCommitFiles,
  readCommitPatch,
  readLineDiff,
  readCommittedLines,
  readLineHistory,
  createRevisionFileReader,
  resolveCommitId,
} from '@plumbline/core/tools/blame-engine/history';

/** The name of the output channel the extension logs to. */
const LOG_CHANNEL_NAME = 'Plumbline';

/** The environment variable that names a window test's cache folder. */
const TEST_CACHE_DIR_VARIABLE = 'PLUMBLINE_TEST_CACHE_DIR';

/** The environment variable that names the folder of a window test's page of the graph. */
const TEST_GRAPH_FOLDER_VARIABLE = 'PLUMBLINE_TEST_GRAPH_FOLDER';

/** The setting whose change turns the lookups of the commits on the screen on or off. */
const LOOK_UP_SETTING = `${SETTINGS_SECTION}.${SETTING_KEY.pullRequestLookUpAutomatically}`;

/** The setting of VS Code that has folders with a single folder in them share a row. */
const COMPACT_FOLDERS = { section: 'scm', key: 'compactFolders' };

/** One MiB, the unit of `plumbline.cache.maxSizeMb`. */
const MIB = 1024 * 1024;

/** One day, the unit of `plumbline.cache.maxIdleDays`. */
const DAY_MS = 86_400_000;

/** How long a document with a cached answer stays visible before its recheck starts (card `km-3`). */
const RECHECK_DELAY_MS = 1000;

/**
 * Starts the extension: wires the modules and registers the lenses' providers and
 * listeners, and starts no git; git work begins when a file document is first shown
 * (card `sh-10`). VS Code calls this through the `activate` export of `index.ts`.
 * @param context - Every registration goes onto its `subscriptions`, which VS Code
 *   disposes on deactivation.
 */
export function activate(context: vscode.ExtensionContext): void {
  const log = vscode.window.createOutputChannel(LOG_CHANNEL_NAME, {
    log: true,
  });
  const currentSettings = () =>
    readSettings(vscode.workspace.getConfiguration(SETTINGS_SECTION));
  const settings = currentSettings();
  const filesView = () => ({
    isList: currentSettings().display.filesViewMode === FILES_VIEW_MODE.list,
    isCompact:
      vscode.workspace
        .getConfiguration(COMPACT_FOLDERS.section)
        .get(COMPACT_FOLDERS.key) !== false,
  });
  const keepFilesView = (mode: FilesViewMode) =>
    keepChoice(
      vscode.workspace.getConfiguration(SETTINGS_SECTION),
      SETTING_KEY.filesViewMode,
      mode,
    );
  let gitRuns = 0;
  const runner = createGitRunner({
    environment: process.env,
    processorCount: os.availableParallelism(),
    maxProcesses: settings.display.gitMaxProcesses,
    onRunEnd: (record) => {
      gitRuns += 1;
      log.info(formatRunRecord({ at: new Date(), ...record }));
    },
  });
  const keys = createKeyMemory(runner);
  const testMode = context.extensionMode === vscode.ExtensionMode.Test;
  const store = openCacheStore({
    folder: testMode
      ? process.env[TEST_CACHE_DIR_VARIABLE]
      : resolveCacheFolder({
          kind: systemKind(),
          env: process.env,
          home: os.homedir(),
        }),
    limits: () => {
      const { display } = currentSettings();
      return {
        maxBytes: display.cacheMaxSizeMb * MIB,
        maxIdleMs: display.cacheMaxIdleDays * DAY_MS,
      };
    },
    log: (line) => log.info(line),
  });
  const locator = createRepoLocator(runner);
  /** Holds what the pages load; a window test brings a page of the graph of its own. */
  const webviewFolder = (isTest = false) => {
    const own = isTest ? process.env[TEST_GRAPH_FOLDER_VARIABLE] : undefined;
    return own === undefined
      ? vscode.Uri.joinPath(context.extensionUri, 'dist/webview')
      : vscode.Uri.file(own);
  };
  let pace: StreamPace = { delayMs: 0, sliceBytes: 65_536 };
  const engineRunner = testMode ? paceStream(runner, () => pace) : runner;
  const githubSettings = () =>
    readGithubSettings(vscode.workspace.getConfiguration(SETTINGS_SECTION));
  const commits = createCommitInfoReader(runner);
  const github = createPullRequests({
    ...{ runner, store, commits },
    showsPictures: () => currentSettings().display.hoverShowAuthorPicture,
    settings: githubSettings,
    mayLookUp: () => currentSettings().display.pullRequestLookUpAutomatically,
    isTest: testMode,
    ...{ environment: process.env, home: os.homedir(), kind: systemKind() },
    nowSeconds: () => Date.now() / 1000,
    onRequestEnd: (end) => log.info(formatRequestRecord(new Date(), end)),
  });
  // What changes a repository for the user holds this gate, so that every view reads it once.
  const gate = createChangeGate({
    onFailure: (error) => log.error(formatFaultRecord(new Date(), error)),
  });
  // The windows of the tests are hidden, and never in front.
  const tellFront = () =>
    gate.setInFront(testMode || vscode.window.state.focused);
  tellFront();
  // The graph and the reviewer have one writer, so that no two of their calls change a repository at once.
  const writer = createGitWriter({
    ...{ environment: process.env, kind: systemKind() },
    isTrusted: () => vscode.workspace.isTrusted,
    onWriteEnd: (record) => log.info(formatWriteRecord(new Date(), record)),
  });
  const actions = createGraphActions({ runner, writer, gate });
  const lens = createLenses({
    authorsCommand: CODE_LENS_COMMANDS.showFunctionHistory,
    menuCommand: MENU_COMMANDS.show,
    screens: Object.values(SCREENS),
    fileBlameStyle: () => currentSettings().display.fileBlameStyle,
    fileBlameTitleWidth: () => currentSettings().display.fileBlameTitleWidth,
    keepFileBlameStyle: (style) =>
      void keepHeatmapStyle(
        vscode.workspace.getConfiguration(SETTINGS_SECTION),
        style,
        (error) => log.warn(formatFaultRecord(new Date(), error)),
      ),
    turnWrapOff: (languageId) =>
      turnWrapOff(languageId, (error) =>
        log.warn(formatFaultRecord(new Date(), error)),
      ),
    filesView,
    codeLensSettings: () => {
      const { display } = currentSettings();
      return { enabled: display.codeLensEnabled, form: display.codeLensForm };
    },
    hoverSettings: () => ({
      showAuthorPicture: currentSettings().display.hoverShowAuthorPicture,
    }),
    usualLineRatio: usualLineRatio(systemKind()),
    openFileCommand: FILE_COMMANDS.openChangedFile,
    openHistoryCommand: FILE_COMMANDS.openHistoryChange,
    fetchHistoryCommand: FILE_COMMANDS.fetchHistory,
    readRepositoryUrls: async (wt) => {
      const read = await readCandidates(runner, wt, githubSettings().hosts);
      return read.ok
        ? read.value.candidates.map(({ repository }) =>
            repositoryUrl(repository),
          )
        : undefined;
    },
    webviewFolder: webviewFolder(),
    showInGraph: (wt, commit) => graph.showCommit(wt, commit),
    actionCommands: {
      openCommit: COMMANDS.openCommit,
      copyCommitId: COMMANDS.copyCommitId,
      openCommitOnGithub: COMMANDS.openCommitOnGithub,
      showInGraph: COMMANDS.showCommitInGraph,
      previousChange: COMMANDS.openPreviousChange,
      fileHistory: COMMANDS.showFileHistory,
      showHoverView: HOVER_COMMANDS.showView,
    },
    pullRequests: github.pullRequests,
    pullCommands: {
      signIn: COMMANDS.signIn,
      lookUp: COMMANDS.lookUpPullRequest,
      openPull: COMMANDS.openPullRequest,
      reviewPull: ROW_COMMANDS.reviewLine,
    },
    history: {
      readFile: createRevisionFileReader(runner),
      readPatch: (...asked) => readCommitPatch(runner, ...asked),
      readFiles: (wt, commit, limit, options) =>
        readCommitFiles(runner, wt, commit, limit, options),
      list: (wt, head, path, limit, options) =>
        listFileHistory(runner, wt, head, path, limit, options),
      readBody: (wt, commit, signal) =>
        readCommitBody(runner, wt, commit, signal),
      readLineDiff: (wt, origin, signal) =>
        readLineDiff(runner, wt, origin, { signal }),
      readLines: (wt, place, limit, options) =>
        readLineHistory(runner, wt, place, limit, options),
      readCommittedLines: (wt, lines, signal) =>
        readCommittedLines(
          runner,
          wt,
          lines,
          currentSettings().results.blameDetectMovedLines,
          signal,
        ),
      resolveCommitId: (wt, id, signal) =>
        resolveCommitId(runner, wt, id, signal),
    },
    checkGit: () => {
      store.open();
      github.warnOfHosts();
      return runner.version();
    },
    locator,
    readHead: (wt, signal) => readHead(runner, wt, signal),
    readCutCommits,
    readUser: (wt) => readUser(runner, wt),
    watch: gate.watch,
    resetKeys: (wt) => keys.reset(wt),
    readFileMark,
    readWriteTime,
    isToBeCommitted: (...asked) => isToBeCommitted(runner, ...asked),
    maskEra: (wt) => keys.maskEra(wt),
    engine: createBlameEngine({
      runner: engineRunner,
      keys,
      store,
      settings: () => {
        const { results } = currentSettings();
        return {
          detectMovedLines: results.blameDetectMovedLines,
          useIgnoreRevsFile: results.blameUseIgnoreRevsFile,
        };
      },
    }),
    commits,
    nowSeconds: () => Date.now() / 1000,
    recheckDelayMs: RECHECK_DELAY_MS,
    log: (line) => log.warn(line),
  });
  // The reviewer and the graph offer the same ones.
  const repositories = createRepositories(locator);
  const keepListed = (isList: boolean) =>
    keepFilesView(isList ? FILES_VIEW_MODE.list : FILES_VIEW_MODE.tree);
  const review = createReview({
    unsentFolder: vscode.Uri.joinPath(context.globalStorageUri, 'unsent')
      .fsPath,
    ...{ filesView, keepFilesView: keepListed, style: REVIEW_STYLE },
    folder: () => webviewFolder(),
    signIn: () => github.signIn(),
    compilerFile: vscode.Uri.joinPath(context.extensionUri, 'dist/comments.js')
      .fsPath,
    checkout: createCheckout(
      { runner, writer, gate, actions },
      context.workspaceState,
    ),
    runner,
    locator,
    worktrees: repositories.list,
    client: github.reviewClient,
    hosts: () => githubSettings().hosts,
    nowSeconds: () => Date.now() / 1000,
    log: (line) => log.warn(line),
  });
  const graph = createGraph({
    ...{ runner, gate, actions, commits },
    ...{ commitPieces: lens.commitPieces, pullRequests: github.pullRequests },
    repositories: repositories.search,
    filesView,
    keepFilesView: keepListed,
    store: context.globalState,
    folder: () => webviewFolder(testMode),
    noteLog: {
      write: (tone, text) => {
        // Somebody who keeps errors alone finds what failed.
        if (tone === 'failed') {
          log.error(text);
        } else {
          log.info(text);
        }
      },
      show: () => log.show(),
    },
  });
  const messages = createMessageWriter({
    ...{ runner, openGit, secrets: context.secrets },
    onWithheld: (namesOnly, shortened) =>
      log.info(formatWithheldRecord(new Date(), namesOnly, shortened)),
    modelOf: (writer, asked) =>
      modelOf(writer, asked, {
        ...{ environment: process.env, home: os.homedir() },
        ...{ kind: systemKind(), isTest: testMode },
        onProvider: (program, name) =>
          log.info(formatProviderRecord(new Date(), program, name)),
        onModel: (one, name) =>
          log.info(formatModelRecord(new Date(), one, name)),
      }),
  });
  setWorkToEnd(async () => {
    await Promise.allSettled([graph.rest(), review.flush()]);
  });
  const titleButtons = answeringCommands({
    refresh: review.refresh,
    openAll: review.openAll,
    openCommit: lens.openChangedFiles,
    previousOfCommit: (beforeOpening, asked) =>
      lens.openOtherFilesOfCommit('previous', asked, beforeOpening),
    nextOfCommit: (beforeOpening, asked) =>
      lens.openOtherFilesOfCommit('next', asked, beforeOpening),
    previousOfReview: (beforeOpening, asked) =>
      review.openOtherFiles('previous', asked, beforeOpening),
    nextOfReview: (beforeOpening, asked) =>
      review.openOtherFiles('next', asked, beforeOpening),
  });
  context.subscriptions.push(
    titleButtons.answers,
    log,
    gate,
    vscode.window.onDidChangeWindowState(tellFront),
    lens,
    review,
    repositories,
    github,
    graph,
    messages,
    createGraphItem({ hasRepository, onKnown: locator.onKnown }),
    { dispose: () => store.dispose() },
    registerOptimizeCommand(runner, locator),
    ...Object.entries({
      ...lensCommands(lens),
      ...titleButtons.commands,
      [COMMANDS.openGraph]: graph.open,
      [COMMANDS.viewFilesAsList]: () => keepFilesView(FILES_VIEW_MODE.list),
      [COMMANDS.viewFilesAsTree]: () => keepFilesView(FILES_VIEW_MODE.tree),
      [COMMANDS.signIn]: () => github.signIn(),
      [COMMANDS.reviewPullRequest]: () => review.ask(),
      [COMMANDS.compareWithComments]: review.compareWithComments,
      [COMMANDS.compareWithoutComments]: review.compareWithoutComments,
      [COMMANDS.openComparedFile]: review.openComparedFile,
      [COMMANDS.chooseMessageModel]: messages.choose,
      [COMMANDS.writeMessage]: messages.write,
      [COMMANDS.stopMessage]: messages.stop,
      [REVIEW_COMMENT_COMMANDS.add]: review.addComment,
      [REVIEW_COMMENT_COMMANDS.delete]: review.deleteComment,
      [ROW_COMMANDS.reviewLine]: async (args: unknown) => {
        const found = readPullPage(args) ?? lens.findPullRequest(args);
        if (found !== undefined) {
          await review.openPage(found.worktree, found.url);
        }
      },
    }).map(([id, act]) => vscode.commands.registerCommand(id, act)),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (concernsGithub(event)) {
        github.settingsChanged();
        lens.hostsChanged();
      }
      if (event.affectsConfiguration(LOOK_UP_SETTING)) {
        github.mayLookUpChanged();
      }
      if (event.affectsConfiguration(WATCHED_SETTINGS.pullRequest)) {
        void review.filtersChanged();
      }
      if (
        event.affectsConfiguration(WATCHED_SETTINGS.files) ||
        event.affectsConfiguration(
          `${COMPACT_FOLDERS.section}.${COMPACT_FOLDERS.key}`,
        )
      ) {
        lens.filesViewChanged();
        graph.filesViewChanged();
        review.filesViewChanged();
      }
      if (event.affectsConfiguration(WATCHED_SETTINGS.blame)) {
        lens.refreshAll();
      }
      if (
        event.affectsConfiguration(WATCHED_SETTINGS.codeLens) ||
        event.affectsConfiguration(WATCHED_SETTINGS.fileBlame) ||
        event.affectsConfiguration(WATCHED_SETTINGS.hover)
      ) {
        lens.redraw();
      }
    }),
  );
  if (context.extensionMode === vscode.ExtensionMode.Test) {
    context.subscriptions.push(
      registerTestCommands({
        snapshot: () => ({
          ...lens.snapshot(),
          gitRuns,
          review: review.shown(),
          ghStarts: github.ghStarts(),
        }),
        graph: () => graph,
        hearReview: review.hear,
        setPace: (next) => (pace = next),
      }),
    );
  }
}
