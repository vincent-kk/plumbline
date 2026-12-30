import { turnWrapOff } from '#vscode/extension/lib/settings/turnWrapOff';
import type { FileBlameStyle } from '#vscode/features/blame/constants/fileBlame';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import type {
  CommitFile,
  FileHistory,
  LineHistory,
} from '@plumbline/tools/blame-engine/history';
import { LINE_HISTORY_LIMIT } from '#vscode/tools/commit-facts/constants/historyLimit';
import { withPictures } from '#vscode/extension/lib/github/withPictures';
import type { LensDependencies } from '#vscode/extension/types/lensDependencies';
import type { RepoWorktree } from '@plumbline/tools/repo';
import {
  COMMANDS,
  CODE_LENS_COMMANDS,
  MENU_COMMANDS,
  FILE_COMMANDS,
  HOVER_COMMANDS,
  ROW_COMMANDS,
} from '#vscode/extension/constants/commands';
import { SCREENS } from '#vscode/extension/constants/screens';
import type { DisplaySettings } from '#vscode/extension/lib/settings/readSettings';
import {
  BEFORE,
  CAST,
  LEAN_DIFF,
  NOW,
  OWN_NAME,
  type CastCommit,
  type CastName,
} from './cast';
import { createFakeEngine } from './createFakeEngine';
import type { World } from './world';
import { sendPicture } from './sendPicture';

const HEAD = 'c0'.repeat(20);
/** How long ago the file was written, in seconds. */
const WRITTEN_AGE = 600;
const WORKTREE: RepoWorktree = {
  root: '/',
  gitDir: '/.git',
  commonDir: '/.git',
  partialClone: false,
};
const GUIDE =
  '# Measuring a wall\n\nMeasure from the bottom, and write the lean in degrees.\n';
const COMMITS: readonly CastCommit[] = Object.values(CAST);

/** The commits of a history as long as the scene asks for, newest first. */
const historyOf = ({ rows, history }: World, limit: number): FileHistory => {
  const shown = new Set(rows.map(({ of }) => of));
  const own = Object.entries(CAST)
    .filter(([name]) => shown.has(name as keyof typeof CAST))
    .map(([, commit]) => commit);
  const newest = [...own].sort((a, b) => b.authorTime - a.authorTime);
  const [first = CAST.lean] = newest;
  const entries =
    history === undefined
      ? newest
      : Array.from({ length: history }, (_, at) => ({
          ...first,
          summary: `Change ${history - at} of the file`,
          authorTime: first.authorTime - at * 86_400,
        }));
  // Every commit changed the file of the scene, and the version before stands for all parents.
  const place = {
    path: LEAN_FILE.path,
    previous: { commit: BEFORE, path: LEAN_FILE.path },
  };
  return {
    entries: entries.slice(0, limit).map((entry) => ({ ...entry, ...place })),
    truncated: entries.length > limit,
  };
};

/** What is known of it without the contents: the oldest commit listed may have renamed the file. */
const partOf = ({ entries }: FileHistory): FileHistory => ({
  entries: entries
    .slice(0, -1)
    .map(({ previous, ...entry }, at, { length }) =>
      at === length - 1
        ? { ...entry, mayBeRenamed: true }
        : { ...entry, ...(previous && { previous }) },
    ),
  truncated: false,
});

/** The same as the history of a line, which stayed on its line. */
const lineHistoryOf = (world: World, limit: number): LineHistory => {
  const { entries, truncated } = historyOf(world, limit);
  return {
    entries: entries.map(({ previous, ...entry }) => ({
      ...entry,
      line: 10,
      ...(previous && { previous: { ...previous, line: 10 } }),
    })),
    truncated,
  };
};

/** The file that every commit of the preview changed. */
const LEAN_FILE: CommitFile = {
  status: 'modified',
  path: 'src/plumb.ts',
  additions: 1,
  deletions: 1,
  oldMode: '100644',
  newMode: '100644',
  oldId: BEFORE,
  newId: CAST.lean.commit,
};

/** The text git would print for a commit. */
const patchOf = ({
  commit,
  authorName,
  authorEmail,
  summary,
  body,
}: CastCommit) =>
  [
    `commit ${commit}`,
    `Author: ${authorName} <${authorEmail}>`,
    '',
    `    ${summary}`,
    ...(body === undefined ? [] : ['', `    ${body}`]),
    '',
    ' src/plumb.ts | 2 +-',
    ' 1 file changed, 1 insertion(+), 1 deletion(-)',
    '',
    'diff --git a/src/plumb.ts b/src/plumb.ts',
    '--- a/src/plumb.ts',
    '+++ b/src/plumb.ts',
    '@@ -10 +10 @@ export function leanOf(wall: Wall): number {',
    '-  const offset = wall.bottom - wall.top;',
    '+  const offset = wall.top - wall.bottom;',
    '',
  ].join('\n');

/**
 * Makes what the lenses stand on in one scene. Everything they draw and every text comes from
 * the product; only the answers of git, of the cache and of GitHub are made up here.
 *
 * @param webviewFolder - Holds the icon font of the side bar.
 * @param lineCountOf - Gives the lines of a file by its path, as blame counts them.
 * @param text - The present text of that file; a diff shows an older one beside it.
 * @param display - The settings of the window, which the scene may override.
 * @param onNothingDone - Called for a press after which the product would do what no scene shows.
 * @param onStyleKept - Called when a press changed the style of the heatmap, of which the settings tell in the product.
 */
export function createWorld(
  world: World,
  webviewFolder: LensDependencies['webviewFolder'],
  lineCountOf: (path: string) => number,
  text: string,
  display: () => DisplaySettings,
  onNothingDone: (what: string) => void,
  onStyleKept: () => void,
): LensDependencies {
  const pulls = fakePullRequests();
  // A scene is one moment: nothing that it leaves unknown is about to be looked up.
  pulls.state.mayLookUp = false;
  if (world.pull !== undefined) {
    for (const { commit } of COMMITS) {
      pulls.traces.set(commit, world.pull);
    }
  }
  for (const [name, trace] of Object.entries(world.pullOf ?? {})) {
    pulls.traces.set(CAST[name as CastName].commit, trace);
  }
  const { watch, unwatch } = pulls.pullRequests;
  const ownPictures = new Map(
    Object.entries(world.picturesOf ?? {}).map(([name, address]) => [
      CAST[name as CastName].commit,
      address,
    ]),
  );
  const pictured = withPictures(
    {
      ...{ watch, unwatch },
      picture: (_wt, commit) =>
        ownPictures.get(commit) ??
        (world.pictureOf?.every((name) => CAST[name].commit !== commit)
          ? undefined
          : world.picture),
    },
    {
      hosts: () => [{ host: 'github.com', kind: 'github' }],
      isWanted: () => display().hoverShowAuthorPicture,
      nowSeconds: () => NOW,
      onLoaded: pulls.changed,
      request: sendPicture,
    },
  );
  const { git } = world;
  /** What a press chose in place of the setting; the next scene has its own again. */
  let keptStyle: FileBlameStyle | undefined;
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
    showInGraph: () => onNothingDone('goes to the commit in the graph'),
    openFileCommand: FILE_COMMANDS.openChangedFile,
    openHistoryCommand: FILE_COMMANDS.openHistoryChange,
    fetchHistoryCommand: FILE_COMMANDS.fetchHistory,
    readRepositoryUrls: async () => world.repositoryUrls ?? [],
    webviewFolder,
    pullCommands: {
      signIn: COMMANDS.signIn,
      lookUp: COMMANDS.lookUpPullRequest,
      openPull: COMMANDS.openPullRequest,
      reviewPull: ROW_COMMANDS.reviewLine,
    },
    pullRequests: {
      ...{ ...pulls.pullRequests, ...pictured },
      ask: () => onNothingDone('looks the pull request up on GitHub'),
    },
    hoverSettings: () => ({
      showAuthorPicture: display().hoverShowAuthorPicture,
    }),
    // The preview is judged on macOS; elsewhere VS Code draws lines lower than this.
    usualLineRatio: 1.5,
    fileBlameStyle: () =>
      keptStyle ?? world.fileBlameStyle ?? display().fileBlameStyle,
    fileBlameTitleWidth: () => display().fileBlameTitleWidth,
    keepFileBlameStyle: (style) => {
      keptStyle = style;
      onStyleKept();
    },
    turnWrapOff: (languageId) => turnWrapOff(languageId, () => undefined),
    filesView: () => ({
      isList: display().filesViewMode === 'list',
      isCompact: true,
    }),
    codeLensSettings: () =>
      world.codeLens ?? {
        enabled: display().codeLensEnabled,
        form: display().codeLensForm,
      },
    history: {
      readFile: async (_wt, commit, path) => {
        const isBefore = commit === BEFORE;
        const name = Buffer.from(path).toString();
        const own = world.contentAt?.(commit, name);
        if (own !== undefined) {
          return { ok: true, value: Buffer.from(own) };
        }
        // Two bytes no text has, and a size that differs.
        const picture = Buffer.alloc(isBefore ? 18_240 : 20_112);
        const lean = isBefore
          ? text.replace('wall.top - wall.bottom', 'wall.bottom - wall.top')
          : text;
        return {
          ok: true,
          value: name.endsWith('.png')
            ? picture
            : Buffer.from(name.endsWith('.md') ? GUIDE : lean),
        };
      },
      readFiles: async () => ({
        ok: true,
        value: {
          parent: BEFORE,
          files: [LEAN_FILE],
          total: world.files?.files?.length ?? 1,
          ...world.files,
        },
      }),
      readPatch: async (_wt, asked) => {
        const found = COMMITS.find(({ commit }) => commit === asked);
        return {
          ok: true,
          value: {
            text: patchOf(found ?? CAST.lean),
            truncated: world.isCommitCut === true,
          },
        };
      },
      list: async (_wt, _head, _path, limit, options) => {
        const value = historyOf(world, limit);
        if (!world.isHistoryPartial) {
          return { ok: true, value };
        }
        if (options?.background) {
          return { ok: true, value: partOf(value) };
        }
        if (world.fetch === 'never-ends') {
          return new Promise<never>(() => undefined);
        }
        return world.fetch === 'fails'
          ? { ok: false, error: { kind: 'exit', code: 1, stderr: '' } }
          : { ok: true, value };
      },
      readCommittedLines: async (_wt, { path, line, lastLine }) => ({
        ok: true,
        value: world.isNew ? undefined : { path, line, lastLine },
      }),
      readLines: async (_wt, { lastLine }) => {
        const all = lineHistoryOf(world, LINE_HISTORY_LIMIT);
        // Of one line there is one change less, by which it is told from the function.
        const ofLine = { ...all, entries: all.entries.slice(0, 1) };
        return {
          ok: true,
          value: world.lineHistory ?? (lastLine === undefined ? ofLine : all),
        };
      },
      readBody: async (_wt, asked) => {
        const { summary = '', body = '' } =
          COMMITS.find(({ commit }) => commit === asked) ?? {};
        return { ok: true, value: `${summary}\n\n${body}` };
      },
      readLineDiff: async () => ({
        ok: true,
        value: world.lineDiff ?? LEAN_DIFF,
      }),
      resolveCommitId: async (_wt, id) => ({
        ok: true,
        value: COMMITS.find(({ commit }) => commit.startsWith(id))?.commit,
      }),
    },
    readUser: async () => ({
      ok: true,
      value: {
        name: OWN_NAME,
        ...(world.userEmail && { email: world.userEmail }),
      },
    }),
    checkGit: async () =>
      git === undefined
        ? { ok: true, value: '2.56.1' }
        : { ok: false, error: git },
    locator: {
      locate: async (file) => ({
        ok: true,
        value: {
          worktree: WORKTREE,
          path: Uint8Array.from(Buffer.from(file.replace(/^\//, ''))),
        },
      }),
      known: () => WORKTREE,
      onKnown: () => ({ dispose: () => undefined }),
      forget: () => undefined,
    },
    readHead: async () => ({ ok: true, value: HEAD }),
    readCutCommits: async () =>
      new Set(world.cloneEnd && [CAST[world.cloneEnd].commit]),
    watch: () => ({ check: async () => undefined, dispose: () => undefined }),
    resetKeys: () => undefined,
    readFileMark: async () => undefined,
    readWriteTime: async () => NOW - WRITTEN_AGE,
    isToBeCommitted: async () => world.isUntracked === true,
    maskEra: () => 0,
    engine: createFakeEngine(world, lineCountOf),
    commits: {
      read: async (_wt, asked) => ({
        ok: true,
        value: new Map(
          COMMITS.filter(({ commit }) => asked.includes(commit)).map(
            ({ commit, authorEmail: authorMail, ...info }) => [
              commit,
              { ...info, authorMail },
            ],
          ),
        ),
      }),
    },
    nowSeconds: () => NOW,
    recheckDelayMs: 1000,
    log: () => undefined,
  };
}
