// The entry of the preview's extension, which VS Code for the Web loads by the `browser` field of
// the manifest that lib/build/buildPreview.mjs makes. It is not part of the product.
import * as vscode from 'vscode';
import type { Reviewer } from '#vscode/features/pull-request/host';
import {
  COMMANDS,
  FILE_COMMANDS,
  HOVER_COMMANDS,
  CODE_LENS_COMMANDS,
  MENU_COMMANDS,
  REVIEW_COMMENT_COMMANDS,
  ROW_COMMANDS,
} from '#vscode/extension/constants/commands';
import { answeringCommands } from '#vscode/extension/lib/commands/answeringCommands';
import { registerOptimizeCommand } from '#vscode/extension/lib/commands/registerOptimizeCommand';
import { createGraphItem } from '#vscode/extension/lib/graph/createGraphItem';
import PREVIEW from './commands.json';
import { createStage, type Stage } from './createStage';
import { SCENES } from './scenes/allScenes';
import { TO_LOOK_AT } from './scenes/toLookAt';
import { tellNotHere } from './tellNotHere';
import { watchBuild } from './watchBuild';

type Lenses = NonNullable<ReturnType<Stage['lenses']>>;

/** Where the last scene's title is kept, so that a reload of the page shows it again. */
const LAST_SCENE = 'lastScene';

/** The scene that the command of the graph shows. */
const USUAL_GRAPH = 'Graph: a usual repository';

const TITLES = SCENES.map(({ title }) => title);
/** What the short list offers and `Next Scene` walks, with what this machine has not left out. */
const SHORT_LIST = Object.entries(TO_LOOK_AT).map(
  ([label, all]) =>
    [
      label,
      all.filter((one) => !one.isOptional || TITLES.includes(one.title)),
    ] as const,
);
const SHORT_TITLES = SHORT_LIST.flatMap(([, all]) =>
  all.map(({ title }) => title),
);

/** The scene in which the reviewer of pull requests can be tried. */
const REVIEWER = 'Review: a pull request is reviewed';
const TRY_REVIEWER = 'Show the Reviewer';

/** Registers the product's commands over the shown scene, and those that choose a scene. */
export async function activate(
  context: vscode.ExtensionContext,
): Promise<void> {
  const stage = createStage(
    vscode.Uri.joinPath(context.extensionUri, 'dist/webview'),
    context.globalState,
  );
  const show = async (title: string | undefined) => {
    const scene = SCENES.find((one) => one.title === title) ?? SCENES[0];
    if (scene !== undefined) {
      await context.workspaceState.update(LAST_SCENE, scene.title);
      titleButtons.answers.dispose();
      titleButtons = makeTitleButtons();
      await stage.show(scene);
      // check.mjs waits for this line.
      console.log(`PREVIEW_SCENE ${scene.title} SHOWN`);
    }
  };
  const step = (by: number) => {
    const at = SHORT_TITLES.indexOf(stage.scene()?.title ?? '');
    const from = at < 0 && by < 0 ? 0 : at;
    return show(SHORT_TITLES.at((from + by) % SHORT_TITLES.length));
  };
  /** Runs a command on the lenses, or tells that the scene has none. */
  const onLenses =
    (act: (lenses: Lenses, args?: unknown) => unknown) => (args?: unknown) => {
      const lenses = stage.lenses();
      return lenses === undefined
        ? tellNotHere('needs a file for this, and this scene shows none')
        : act(lenses, args);
    };
  const offerReviewer = async () => {
    const chosen = await vscode.window.showInformationMessage(
      'Not connected in the preview: pull requests are reviewed in a scene of their own.',
      TRY_REVIEWER,
    );
    if (chosen === TRY_REVIEWER) {
      await show(REVIEWER);
    }
  };
  /** Runs a command on the reviewer, or offers the scene that has one. */
  const onReviewer = (act: (reviewer: Reviewer) => Promise<void>) => () => {
    const reviewer = stage.reviewer();
    return reviewer === undefined ? offerReviewer() : act(reviewer);
  };
  /** Does for a button in a title bar what the scene has it for, or tells that it has nothing. */
  const orOffer = async (
    act: (() => Promise<boolean>) | undefined,
    offer: () => unknown,
  ) => {
    if (act !== undefined) {
      return act();
    }
    await offer();
    return false;
  };
  /** Turns the pages of a tab with files of a commit, or of a pull request, in the scene that has them. */
  const turnCommit = async (
    ...given: Parameters<Lenses['openOtherFilesOfCommit']>
  ) => (await stage.lenses()?.openOtherFilesOfCommit(...given)) === true;
  const turnReview = async (...given: Parameters<Reviewer['openOtherFiles']>) =>
    (await stage.reviewer()?.openOtherFiles(...given)) === true;
  /** Makes the buttons in title bars, which begin anew with each scene: one that waits for what never ends would do nothing in the next. */
  const makeTitleButtons = () =>
    answeringCommands({
      refresh: () => orOffer(stage.reviewer()?.refresh, offerReviewer),
      openAll: (beforeOpening) => {
        const reviewer = stage.reviewer();
        return orOffer(
          reviewer && (() => reviewer.openAll(beforeOpening)),
          offerReviewer,
        );
      },
      previousOfCommit: (beforeOpening, asked) =>
        turnCommit('previous', asked, beforeOpening),
      nextOfCommit: (beforeOpening, asked) =>
        turnCommit('next', asked, beforeOpening),
      previousOfReview: (beforeOpening, asked) =>
        turnReview('previous', asked, beforeOpening),
      nextOfReview: (beforeOpening, asked) =>
        turnReview('next', asked, beforeOpening),
      openCommit: (beforeOpening) => {
        const lenses = stage.lenses();
        return orOffer(
          lenses && (() => lenses.openChangedFiles(beforeOpening)),
          () => tellNotHere('needs a file for this, and this scene shows none'),
        );
      },
    });
  let titleButtons = makeTitleButtons();
  /** No program runs in a page of the browser, so nobody can be asked for a message. */
  const tellNoMessage = () =>
    vscode.window.showInformationMessage(
      'The preview writes no commit messages.',
    );
  const handlers: Readonly<Record<string, (args?: unknown) => unknown>> = {
    [COMMANDS.openCommit]: onLenses((lenses, args) => lenses.openCommit(args)),
    [COMMANDS.openCommitPatch]: onLenses((lenses, args) =>
      lenses.openCommitPatch(args),
    ),
    [COMMANDS.copyCommitId]: onLenses((lenses, args) =>
      lenses.copyCommitId(args),
    ),
    [COMMANDS.openCommitOnGithub]: onLenses((lenses, args) =>
      lenses.openCommitOnGithub(args),
    ),
    [COMMANDS.showCommitInGraph]: onLenses((lenses, args) =>
      lenses.showCommitInGraph(args),
    ),
    [COMMANDS.openFileAtCommit]: onLenses((lenses, args) =>
      lenses.openFileAtCommit(args),
    ),
    [COMMANDS.openPreviousChange]: onLenses((lenses, args) =>
      lenses.openPreviousChange(args),
    ),
    [HOVER_COMMANDS.showView]: onLenses((lenses, args) =>
      lenses.showHoverView(args),
    ),
    [FILE_COMMANDS.openChangedFile]: onLenses((lenses, asked) =>
      lenses.openChangedFile(asked),
    ),
    [FILE_COMMANDS.openHistoryChange]: onLenses((lenses, asked) =>
      lenses.history.openChange(asked),
    ),
    [FILE_COMMANDS.fetchHistory]: onLenses((lenses, asked) =>
      lenses.history.fetchRest(asked),
    ),
    [COMMANDS.openHistoryPull]: onLenses((lenses, asked) =>
      lenses.history.openPull(asked),
    ),
    [COMMANDS.openHistoryCommit]: onLenses((lenses, asked) =>
      lenses.history.openCommit(asked),
    ),
    [COMMANDS.copyHistoryCommitId]: onLenses((lenses, asked) =>
      lenses.history.copyCommitId(asked),
    ),
    [COMMANDS.showHistoryInGraph]: onLenses((lenses, asked) =>
      lenses.history.showInGraph(asked),
    ),
    [COMMANDS.viewFilesAsList]: () => stage.viewFilesAs('list'),
    [COMMANDS.viewFilesAsTree]: () => stage.viewFilesAs('tree'),
    [COMMANDS.pinCommitDetails]: onLenses((lenses) =>
      lenses.pinCommitDetails(true),
    ),
    [COMMANDS.unpinCommitDetails]: onLenses((lenses) =>
      lenses.pinCommitDetails(false),
    ),
    [COMMANDS.showFileHistory]: onLenses((lenses, args) =>
      lenses.showFileHistory(args),
    ),
    [COMMANDS.toggleFileBlame]: onLenses((lenses, args) =>
      lenses.toggleFileBlame(args),
    ),
    [CODE_LENS_COMMANDS.showFunctionHistory]: onLenses((lenses, args) =>
      lenses.showFunctionHistory(args),
    ),
    [MENU_COMMANDS.show]: onLenses((lenses) => lenses.showMenu()),
    [COMMANDS.toggleCommits]: onLenses((lenses, args) =>
      lenses.toggleCommits(args),
    ),
    [COMMANDS.hideCommits]: onLenses((lenses, args) =>
      lenses.showCommits(false, args),
    ),
    [COMMANDS.showCommits]: onLenses((lenses, args) =>
      lenses.showCommits(true, args),
    ),
    // It takes the place of the scene; the product opens a tab beside the file.
    [COMMANDS.openGraph]: () => show(USUAL_GRAPH),
    [COMMANDS.fetchMissingObjects]: onLenses((lenses) => lenses.fetchActive()),
    [COMMANDS.lookUpPullRequest]: onLenses((lenses, args) =>
      lenses.lookUpPullRequest(args),
    ),
    [COMMANDS.openPullRequest]: onLenses((lenses, args) =>
      lenses.openPullRequest(args),
    ),
    [COMMANDS.copyPullRequestLink]: onLenses((lenses, args) =>
      lenses.copyPullRequestLink(args),
    ),
    [COMMANDS.signIn]: () =>
      vscode.window.showInformationMessage('The preview signs in nowhere.'),
    [COMMANDS.chooseMessageModel]: tellNoMessage,
    [COMMANDS.writeMessage]: tellNoMessage,
    [COMMANDS.stopMessage]: tellNoMessage,
    [COMMANDS.compareWithComments]: () =>
      stage.reviewer()?.compareWithComments() ??
      stage.comparison()?.back() ??
      tellNotHere('goes back to the comparison with its comments'),
    [COMMANDS.compareWithoutComments]: () =>
      stage.reviewer()?.compareWithoutComments() ??
      stage.comparison()?.strip() ??
      tellNotHere('compares the two sides of a pull request in front'),
    [COMMANDS.openComparedFile]: () =>
      stage.reviewer()?.openComparedFile() ??
      tellNotHere('opens the file of the comparison in front'),
    [COMMANDS.reviewPullRequest]: onReviewer((reviewer) => reviewer.ask()),
    [ROW_COMMANDS.reviewLine]: offerReviewer,
    [REVIEW_COMMENT_COMMANDS.add]: (reply) =>
      stage.reviewer()?.addComment(reply as vscode.CommentReply),
    [REVIEW_COMMENT_COMMANDS.delete]: (comment) =>
      stage.reviewer()?.deleteComment(comment),
    ...Object.fromEntries(
      Object.keys(titleButtons.commands).map((id) => [
        id,
        (asked: unknown) => titleButtons.commands[id]?.(asked),
      ]),
    ),
    [PREVIEW.show]: async () => {
      const picked = await vscode.window.showQuickPick(
        SHORT_LIST.flatMap(([label, all]) => [
          { label, title: '', kind: vscode.QuickPickItemKind.Separator },
          ...all,
        ]),
        { placeHolder: 'Choose what the preview shows' },
      );
      if (picked !== undefined) {
        await show(picked.title);
      }
    },
    [PREVIEW.showAny]: async () => {
      const title = await vscode.window.showQuickPick(TITLES, {
        placeHolder: 'Choose any scene of the checks',
      });
      if (title !== undefined) {
        await show(title);
      }
    },
    [PREVIEW.next]: () => step(1),
    [PREVIEW.previous]: () => step(-1),
    [PREVIEW.takeReview]: () => stage.reviewer()?.takeReview(),
  };
  context.subscriptions.push(
    { dispose: () => titleButtons.answers.dispose() },
    createGraphItem({
      hasRepository: async () => true,
      onKnown: () => ({ dispose: () => undefined }),
    }),
    stage,
    await watchBuild(context.extensionUri),
    ...Object.entries(handlers).map(([id, handler]) =>
      vscode.commands.registerCommand(id, handler),
    ),
    registerOptimizeCommand(
      {
        version: async () => {
          const git = stage.scene()?.world.git;
          return git === undefined
            ? { ok: true, value: '2.56.1' }
            : { ok: false, error: git };
        },
        run: async () => ({ ok: true, value: Buffer.alloc(0) }),
      },
      {
        locate: async () => ({
          ok: true,
          value: {
            worktree: {
              root: '/',
              gitDir: '/.git',
              commonDir: '/.git',
              partialClone: false,
            },
            path: new Uint8Array(),
          },
        }),
      },
    ),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('plumbline')) {
        stage.lenses()?.redraw();
        stage.lenses()?.filesViewChanged();
      }
    }),
  );
  // A command of the product that nothing here answers would fail only when it is pressed.
  const { contributes } = context.extension.packageJSON as {
    contributes: { commands: { command: string }[] };
  };
  const registered = new Set(await vscode.commands.getCommands(true));
  const missing = contributes.commands
    .map(({ command }) => command)
    .filter((command) => !registered.has(command));
  if (missing.length > 0) {
    throw new Error(`the preview does not register ${missing.join(', ')}`);
  }
  const unknown = SHORT_TITLES.filter((title) => !TITLES.includes(title));
  if (unknown.length > 0) {
    throw new Error(`no scene is called ${unknown.join(', ')}`);
  }
  await show(context.workspaceState.get(LAST_SCENE));
}
