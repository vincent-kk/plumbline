import * as vscode from 'vscode';
import { createLenses } from '#vscode/extension/lib/lenses/createLenses';
import {
  type FilesViewMode,
  SETTING_KEY,
  SETTINGS_SECTION,
} from '#vscode/extension/constants/settings';
import {
  CAN_OPEN_FILE_CONTEXT_KEY,
  CAN_RETURN_CONTEXT_KEY,
  CAN_STRIP_CONTEXT_KEY,
} from '#vscode/features/pull-request/host/constants/views';
import { blameLineCount } from '#vscode/features/blame/lib/edits/blameLineCount';
import { COMMANDS } from '#vscode/extension/constants/commands';
import { readSettings } from '#vscode/extension/lib/settings/readSettings';
import PREVIEW from './commands.json';
import { createSceneSettings } from './createSceneSettings';
import { showGraph } from './graph/host/showGraph';
import { showComparison, type ShownComparison } from './review/showComparison';
import { showReviewer, type ShownReviewer } from './review/showReviewer';
import { tellNotHere } from './tellNotHere';
import type { Pose, Scene } from './scenes/scene';
import { NOW } from './world/cast';
import { createWorld } from './world/createWorld';

const DEFAULT_FILE = 'src/plumb.ts';
const DEFAULT_LINE = 10;
/** The longest wait for the lenses to draw before a pose is taken all the same. */
const DRAW_MS = 3000;
/** Longer than the cursor rests until the picture of an author is loaded for the hover. */
const PICTURE_MS = 500;

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const run = (command: string, ...args: unknown[]) =>
  vscode.commands.executeCommand(command, ...args);

/** Shows a view and leaves the focus in the editor. */
const KEEP_FOCUS = { preserveFocus: true };

/** What each pose runs; those that wait for the user are not waited for. */
const POSES: Readonly<Record<Pose, () => void>> = {
  hover: () => void run('editor.action.showHover', { focus: 'noAutoFocus' }),
  'file-blame': () => void run(COMMANDS.toggleFileBlame),
  fetch: () => void run(COMMANDS.fetchMissingObjects),
  'file-history': () => void run(COMMANDS.showFileHistory),
  'open-commit': () => void run(COMMANDS.openCommit),
  'open-commit-patch': () => void run(COMMANDS.openCommitPatch),
  'copy-commit-id': () => void run(COMMANDS.copyCommitId),
  'commit-on-github': () => void run(COMMANDS.openCommitOnGithub),
  'file-at-commit': () => void run(COMMANDS.openFileAtCommit),
  'previous-change': () => void run(COMMANDS.openPreviousChange),
  'open-pull': () => void run(COMMANDS.openPullRequest),
  // VS Code draws the code lenses again only while the editor has the focus.
  'side-bar': () => void run('plumbline.commitDetails.focus', KEEP_FOCUS),
  'changed-files': () => void run('plumbline.changedFiles.focus', KEEP_FOCUS),
  optimize: () => void run(COMMANDS.optimizeRepository),
};

/** Counts the lines of an open file as blame does. */
const lineCountOf = (path: string) => {
  const document = vscode.workspace.textDocuments.find(
    ({ uri }) => uri.fsPath.replace(/^\//, '') === path,
  );
  if (document === undefined) {
    throw new Error(`${path} is not open`);
  }
  const last = document.lineAt(document.lineCount - 1);
  return blameLineCount(document.lineCount, last.text === '');
};

/** The lenses of the scene that is shown now. */
export interface Stage extends vscode.Disposable {
  readonly lenses: () => ReturnType<typeof createLenses> | undefined;
  /** The scene that is shown, for the commands that need its world. */
  readonly scene: () => Scene | undefined;
  /** The reviewer of pull requests, in a scene that has one. */
  readonly reviewer: () => ShownReviewer | undefined;
  /** The comparison of a pull request that is shown. */
  readonly comparison: () => ShownComparison | undefined;
  /** Changes the setting as the product does; the next scene has its own again. */
  viewFilesAs(mode: FilesViewMode): Promise<void>;
  /** Puts new lenses over the scene's world, shows its file and takes its pose. */
  show(scene: Scene): Promise<void>;
}

/**
 * Creates an empty stage.
 * @param webviewFolder - Holds the icon font.
 * @param memory - Keeps over a reload what the settings of a scene replaced.
 */
export function createStage(
  webviewFolder: vscode.Uri,
  memory: vscode.Memento,
): Stage {
  let lenses: ReturnType<typeof createLenses> | undefined;
  let shown: Scene | undefined;
  let graph: vscode.Disposable | undefined;
  let reviewer: ShownReviewer | undefined;
  const settings = createSceneSettings(memory);
  let comparison: ShownComparison | undefined;
  /** Waits until the lenses have settled; a scene that never settles goes on after a while. */
  const drawn = async () => {
    const end = Date.now() + DRAW_MS;
    while (Date.now() < end) {
      const { refreshes, documents } = lenses?.snapshot() ?? {};
      const isSettled =
        refreshes !== undefined &&
        refreshes.started > 0 &&
        refreshes.started === refreshes.settled;
      if (
        isSettled &&
        documents?.some(
          ({ lineEndText, status }) =>
            lineEndText !== undefined || status !== undefined,
        )
      ) {
        return;
      }
      await pause(50);
    }
  };
  return {
    lenses: () => lenses,
    scene: () => shown,
    reviewer: () => reviewer,
    comparison: () => comparison,
    viewFilesAs: (mode) =>
      settings.use({
        ...shown?.settings,
        [`${SETTINGS_SECTION}.${SETTING_KEY.filesViewMode}`]: mode,
      }),
    show: async (scene) => {
      lenses?.dispose();
      lenses = undefined;
      await run('setContext', PREVIEW.onStage, false);
      reviewer?.dispose();
      reviewer = undefined;
      await run('setContext', PREVIEW.onReview, false);
      // The product's reviewer ends with the window, so it leaves the keys as they were.
      await run('setContext', CAN_STRIP_CONTEXT_KEY, false);
      await run('setContext', CAN_RETURN_CONTEXT_KEY, false);
      await run('setContext', CAN_OPEN_FILE_CONTEXT_KEY, false);
      shown = scene;
      vscode.debug.removeBreakpoints(vscode.debug.breakpoints);
      await settings.use(scene.settings);
      await run('workbench.action.closeAllEditors');
      await run('notifications.clearAll');
      graph?.dispose();
      graph = undefined;
      comparison?.dispose();
      comparison = undefined;
      if (scene.graph !== undefined) {
        await run('workbench.action.closeSidebar');
        graph = await showGraph(webviewFolder, scene.graph, NOW);
        return;
      }
      if (scene.comparison !== undefined) {
        await run('workbench.action.closeSidebar');
        comparison = await showComparison();
        if (scene.comparison !== 'dimmed') {
          await run(COMMANDS.compareWithoutComments);
        }
        if (scene.comparison === 'with comments again') {
          await run(COMMANDS.compareWithComments);
        }
        return;
      }
      await run('workbench.view.explorer');
      const [folder] = vscode.workspace.workspaceFolders ?? [];
      if (folder === undefined) {
        throw new Error('the preview was opened without its folder');
      }
      const uri = vscode.Uri.joinPath(folder.uri, scene.file ?? DEFAULT_FILE);
      const document = await vscode.workspace.openTextDocument(uri);
      const world = createWorld(
        scene.world,
        webviewFolder,
        lineCountOf,
        document.getText(),
        () =>
          readSettings(vscode.workspace.getConfiguration(SETTINGS_SECTION))
            .display,
        tellNotHere,
        () => lenses?.redraw(),
      );
      if (scene.breakpoint !== undefined) {
        const at = document.lineAt(scene.breakpoint - 1).range;
        vscode.debug.addBreakpoints([
          new vscode.SourceBreakpoint(new vscode.Location(uri, at)),
        ]);
      }
      const { range } = document.lineAt((scene.line ?? DEFAULT_LINE) - 1);
      await vscode.window.showTextDocument(document, {
        preview: false,
        selection: new vscode.Range(range.end, range.end),
      });
      const created = createLenses(world);
      lenses = created;
      await run('setContext', PREVIEW.onStage, true);
      await drawn();
      if (scene.pose === 'hover' && scene.world?.picture !== undefined) {
        await pause(PICTURE_MS);
      }
      if (scene.pose !== undefined && lenses === created) {
        POSES[scene.pose]();
      }
      if (scene.thenPose !== undefined && lenses === created) {
        POSES[scene.thenPose]();
      }
      if (scene.nextFile !== undefined && lenses === created) {
        await vscode.window.showTextDocument(
          vscode.Uri.joinPath(folder.uri, scene.nextFile),
          { preview: false },
        );
      }
      if (scene.review !== undefined && lenses === created) {
        await run('setContext', PREVIEW.onReview, true);
        reviewer = await showReviewer(scene.review, webviewFolder);
      }
    },
    dispose: () => {
      graph?.dispose();
      comparison?.dispose();
      reviewer?.dispose();
      lenses?.dispose();
    },
  };
}
