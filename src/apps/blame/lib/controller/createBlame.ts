import * as vscode from 'vscode';
import type { Blame } from '../../types/blame';
import type { BlameChange } from '../../types/blameChange';
import type { DocumentRecord } from '../../types/documentRecord';
import type { BlameDependencies } from '../../types/blameDependencies';
import { createCommitColumn } from '../commitColumn/createCommitColumn';
import { createFileBlameLens } from '../fileBlame/createFileBlameLens';
import { pullLinkCommands } from '../commands/pullLinkCommands';
import { commitCommands } from '../commands/commitCommands';
import { lineCommands } from '../commands/lineCommands';
import { offerNoWrap } from '../commands/offerNoWrap';
import { resolveTarget } from '../commands/resolveTarget';
import { wholeLineEdits } from '../edits/wholeLineEdits';
import { tellNoCommit } from '../commands/tellNoCommit';
import { shownFileEditor } from '../documents/utils/shownFileEditor';
import { createActiveFetcher } from '../documents/createActiveFetcher';
import { createDocumentStore } from '../documents/createDocumentStore';
import { snapshotDocuments } from '../documents/snapshotDocuments';
import { createCommitHover } from '../hover/createCommitHover';
import { createLineCards } from '../hover/createLineCards';
import { createHoverView } from '../hover/createHoverView';
import { createHoverReads } from '../hover/reads/createHoverReads';
import { showHoverView } from '../hover/showHoverView';
import { createPullWatch } from '../pulls/createPullWatch';
import { tellReferences } from '../pulls/tellReferences';
import { createLineEndLens } from '../lineEnd/createLineEndLens';
import { wrapsLines } from '../rules/wrapsLines';
import { cursorLine } from '../status/cursorLine';
import { createStatusItem } from '../status/createStatusItem';
import { createDrawing } from './createDrawing';
import { isBlamed } from '../status/isBlamed';
import { standInOf } from '../status/standInOf';
import { openStatusMenu } from '../status/openStatusMenu';

/** The VS Code command that shows a setting, and the setting by which a wrong ignore file is left out. */
const OPEN_SETTINGS_COMMAND = 'workbench.action.openSettings';
const IGNORE_FILE_SETTING = 'plumbline.blame.useIgnoreRevsFile';
/** The settings of VS Code that decide whether a file can have the column of commits, and how large its pictures are. */
const COLUMN_SETTINGS = [
  'editor.wordWrap',
  'editor.fontSize',
  'editor.lineHeight',
];

/**
 * Creates the blame over one document store: at the line end of the cursor, over a whole file, in the hover and in the status
 * bar. Work starts when a file document is first shown, never during activation (card `sh-10`): the first refresh waits for the
 * next turn of the event loop. Event handlers are registered with VS Code, which calls them by name.
 */
export function createBlame(given: BlameDependencies): Blame {
  const changes = new vscode.EventEmitter<BlameChange>();
  const watch = tellReferences(given);
  const deps: BlameDependencies = {
    ...given,
    watch: (wt, on) =>
      watch(wt, (change) => {
        hoverReads.forget(wt);
        changes.fire({ kind: 'repository', worktree: wt });
        on(change);
      }),
  };
  const records = new Map<string, DocumentRecord>();
  const fileBlame = createFileBlameLens(deps, records);
  const { showsCommits } = fileBlame;
  const column = createCommitColumn(deps, records, showsCommits);
  const lineEnd = createLineEndLens(deps, records, showsCommits);
  const hoverViews = createHoverView(() => performance.now());
  const hoverReads = createHoverReads(deps, deps.commitReads);
  const cardOf = createLineCards(deps, records, hoverReads);
  const status = createStatusItem(deps, records, cardOf, fileBlame);
  const pulls = createPullWatch(
    deps,
    records,
    deps.commitsBeside,
    fileBlame.isOn,
  );
  const cursorChanged = () => changes.fire({ kind: 'cursor' });
  const drawing = createDrawing({
    ...{ column, fileBlame, lineEnd, pulls, status },
    onDocument: (uri) => changes.fire({ kind: 'document', uri }),
  });
  /** Changes whole-file blame, and all that depends on it. */
  const changeFileBlame = (change: () => void) => {
    change();
    drawing.fileBlame();
  };
  const changeAsked = (args: unknown, change: () => void) => {
    // It can be turned off from any file, but on only from one with a blame.
    if (
      fileBlame.isOn() ||
      isBlamed(resolveTarget(records, args, shownFileEditor)?.record)
    ) {
      changeFileBlame(change);
    } else {
      tellNoCommit(records, args, true, shownFileEditor);
    }
  };
  /**
   * Changes the column of commits. Where lines wrap nothing would change on the screen, which looks like a key that was not heard: it
   * comes there once the user has word wrap turned off.
   */
  const changeCommits = (args: unknown, change: () => void) =>
    changeAsked(args, () => {
      const target = resolveTarget(records, args, shownFileEditor);
      if (target === undefined || !wrapsLines(target.document)) {
        change();
        return;
      }
      void offerNoWrap(target.document, deps.turnWrapOff).then((isFree) => {
        if (isFree) {
          changeFileBlame(() => fileBlame.setCommits(true));
        }
      });
    });
  /**
   * Has the document read that the user is in, when it is a version of a file, and remembers the editor, for the time when they
   * are in none that has a blame.
   */
  const enterActive = () => {
    const editor = vscode.window.activeTextEditor;
    if (editor !== undefined) {
      void store.enter(editor.document);
    }
    const record = editor && records.get(editor.document.uri.toString());
    if (editor !== undefined && record !== undefined) {
      record.lastActive = { editor, at: performance.now() };
    }
  };
  const store = createDocumentStore(deps, records, drawing.document);
  const fetcher = createActiveFetcher(deps, records, store.refresh, () => {
    status.show();
    cursorChanged();
  });
  const subscriptions: vscode.Disposable[] = [
    column,
    lineEnd,
    status,
    hoverReads,
    createCommitHover(
      cardOf,
      fileBlame.isOn,
      showsCommits,
      hoverViews,
      pulls.hover,
      store.enter,
    ),
    fileBlame,
    pulls,
    vscode.window.onDidChangeTextEditorVisibleRanges(({ textEditor }) => {
      // It only reads names again that could not be read before.
      void fileBlame.render(textEditor);
      void column.render(textEditor);
      pulls.update();
    }),
    vscode.window.onDidChangeVisibleTextEditors((editors) => {
      store.showNew(editors);
      enterActive();
      store.reprioritize();
      drawing.editors(editors);
    }),
    // An editor that VS Code has only just made can get its column after it was told of.
    vscode.window.onDidChangeTextEditorViewColumn(({ textEditor }) => {
      void fileBlame.render(textEditor);
      void column.render(textEditor);
      void lineEnd.render(textEditor);
      status.show();
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (COLUMN_SETTINGS.some((one) => event.affectsConfiguration(one))) {
        drawing.all();
      }
    }),
    vscode.window.onDidChangeActiveColorTheme(({ kind }) =>
      fileBlame.recolor(kind),
    ),
    vscode.window.onDidChangeActiveTextEditor(() => {
      enterActive();
      store.reprioritize();
      status.show();
      cursorChanged();
    }),
    vscode.window.onDidChangeTextEditorSelection((event) => {
      void lineEnd.render(event.textEditor);
      status.follow();
      pulls.update();
      cursorChanged();
    }),
    vscode.workspace.onDidChangeTextDocument((event) => {
      const changed = event.contentChanges.length > 0;
      store.changed(event.document, event.contentChanges);
      if (changed) {
        const { document } = event;
        changes.fire({
          kind: 'edit',
          uri: document.uri.toString(),
          edits: wholeLineEdits(event.contentChanges, (line) =>
            line < document.lineCount ? document.lineAt(line).text : '',
          ),
        });
      }
      if (event.document === vscode.window.activeTextEditor?.document) {
        // One that could not be read before has its text only now.
        enterActive();
      }
      drawing.document(event.document);
    }),
    vscode.workspace.onDidSaveTextDocument((document) =>
      store.refresh(document),
    ),
    vscode.workspace.onDidOpenTextDocument((document) => {
      const isShown = vscode.window.visibleTextEditors.some(
        (editor) => editor.document === document,
      );
      // It was closed a moment ago, when only its language is another one.
      if (isShown) {
        void store.refresh(document);
        enterActive();
      }
    }),
    vscode.workspace.onDidCloseTextDocument((document) => {
      fetcher.close(document);
      store.close(document);
      changes.fire({ kind: 'closed', uri: document.uri.toString() });
    }),
    vscode.window.onDidChangeWindowState(({ focused }) => {
      if (focused) {
        store.showNew(vscode.window.visibleTextEditors);
      }
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      deps.locator.forget();
      status.show();
    }),
  ];
  status.show();
  const pullLinks = pullLinkCommands(deps, records);
  const commits = commitCommands(deps, records);
  const first = setTimeout(() => {
    store.showNew(vscode.window.visibleTextEditors);
    enterActive();
  }, 0);
  return {
    dispose: () => {
      clearTimeout(first);
      store.dispose();
      for (const subscription of subscriptions) {
        subscription.dispose();
      }
      changes.dispose();
    },
    onChange: changes.event,
    cursor: () => cursorLine(records),
    documentOf: (uri) => records.get(uri),
    standInOf: (uri) => standInOf(records.get(uri)),
    watchPulls: pulls.update,
    fetchActive: fetcher.fetchActive,
    refreshAll: store.refreshAll,
    redraw: drawing.all,
    toggleFileBlame: (args) => changeAsked(args, fileBlame.toggle),
    toggleCommits: (args) => changeCommits(args, fileBlame.toggleCommits),
    showCommits: (isWanted, args) =>
      changeCommits(args, () => fileBlame.setCommits(isWanted)),
    showMenu: () =>
      openStatusMenu(records, {
        screens: deps.screens,
        isOn: fileBlame.isOn(),
        onHeatmap: () => changeFileBlame(fileBlame.toggle),
        onFix: (act, uri) => {
          if (act === 'fetch') {
            void fetcher.fetch(uri);
          } else if (act === 'check') {
            store.refreshAll();
          } else {
            void vscode.commands.executeCommand(
              OPEN_SETTINGS_COMMAND,
              IGNORE_FILE_SETTING,
            );
          }
        },
      }),
    findPullRequest: pullLinks.find,
    openPullRequest: pullLinks.open,
    copyPullRequestLink: pullLinks.copy,
    openCommit: commits.open,
    openCommitPatch: commits.openPatch,
    copyCommitId: commits.copyId,
    openCommitOnGithub: commits.openOnGithub,
    showCommitInGraph: commits.showInGraph,
    ...lineCommands(deps, records),
    showHoverView: (args) =>
      showHoverView(records, hoverViews, showsCommits, args),
    snapshot: () => snapshotDocuments(records, store.counters()),
  };
}
