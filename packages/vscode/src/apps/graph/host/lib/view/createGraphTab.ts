import { randomUUID } from 'node:crypto';
import * as vscode from 'vscode';
import type { Sha } from '@plumbline/core/tools/git';
import { ICON_FONTS } from '#vscode/tools/page-kit';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { writePage, type Html } from '@plumbline/core/tools/safe-text';
import { GRAPH_VIEW_TYPE, VIEW_TEXT } from '../../constants/view';
import type { HostDeps } from '../../types/hostDeps';
import type { HostMessage } from '../../types/hostMessage';
import { createGraphHost } from '../createGraphHost';
import { shape, text } from '#vscode/tools/page-messages';
import { createHostWindow } from './createHostWindow';
import type { NoteLog } from './showNote';
import { graphShell } from './graphShell';

/** What the tab is made with; it numbers and shows things itself. */
export interface GraphTabOptions extends Omit<
  HostDeps,
  'nextNumber' | 'window'
> {
  /** Holds what the page may load: its script and the fonts of the icons. */
  readonly folder: () => vscode.Uri;
  /** What the page looks like, which its own module says. */
  readonly style?: Html;
  /** The codicon of the tab. */
  readonly icon: string;
  /** Keeps what a note has no room for, as the words of git. */
  readonly noteLog: NoteLog;
}

/** The one tab of the graph in a window. */
export interface GraphTab extends vscode.Disposable {
  /** Opens it, or goes to it. */
  open(): void;
  /** Opens it or goes to it, and has it show a commit. */
  showCommit(worktree: RepoWorktree, commit: Sha): void;
  /** The tab while there is one. */
  panel(): vscode.WebviewPanel | undefined;
  /** Tells the page that `filesView` says something else. */
  filesViewChanged(): void;
  /** How many operations go on. */
  runs(): number;
  /** Resolves when those have ended, also after the tab is gone. */
  rest(): Promise<void>;
}

/** The script of the page, in its folder. */
const SCRIPT = 'graph.js';

/** What the page keeps over the end of a window; a repository is named by 64 letters. */
const PAGE_STATE = shape({ repository: text(64) });

/** Creates it. Nothing is read before it is opened. */
export function createGraphTab({
  folder,
  noteLog,
  icon,
  style,
  ...deps
}: GraphTabOptions): GraphTab {
  let number = 0;
  let panel: vscode.WebviewPanel | undefined;
  /** The one way to the page. */
  const post = (message: HostMessage) =>
    void panel?.webview.postMessage(message);
  const host = createGraphHost(
    {
      ...deps,
      nextNumber: () => (number += 1),
      window: createHostWindow(() => panel?.reveal(), noteLog),
    },
    post,
  );
  const mayDo = () => ({ enableScripts: true, localResourceRoots: [folder()] });
  const adopt = (opened: vscode.WebviewPanel) => {
    panel = opened;
    opened.iconPath = new vscode.ThemeIcon(icon);
    const { webview } = opened;
    const root = folder();
    const addressOf = (file: string) =>
      webview.asWebviewUri(vscode.Uri.joinPath(root, file)).toString();
    webview.onDidReceiveMessage(host.hear);
    opened.onDidChangeViewState(() => host.setVisible(opened.visible));
    opened.onDidDispose(() => {
      panel = undefined;
      host.close();
    });
    host.setVisible(opened.visible);
    writePage(
      webview,
      graphShell({
        ...{ nonce: randomUUID(), cspSource: webview.cspSource },
        style,
        scriptAddress: addressOf(SCRIPT),
        fontAddress: addressOf(ICON_FONTS.usual),
        ownFontAddress: addressOf(ICON_FONTS.own),
      }),
    );
  };
  const listening = [
    vscode.window.registerWebviewPanelSerializer(GRAPH_VIEW_TYPE, {
      deserializeWebviewPanel: async (restored, state: unknown) => {
        // Another one was opened meanwhile, and can hold a question or an outcome.
        if (panel !== undefined) {
          restored.dispose();
          return;
        }
        const key = PAGE_STATE(state)?.value.repository;
        if (key !== undefined) {
          host.remember(key);
        }
        restored.webview.options = mayDo();
        adopt(restored);
      },
    }),
    vscode.workspace.onDidSaveTextDocument(host.workChanged),
    vscode.window.onDidChangeWindowState(({ focused }) => {
      if (focused) {
        host.workChanged();
      }
    }),
  ];
  const open = () => {
    if (panel === undefined) {
      const column = vscode.ViewColumn.Active;
      // A question, the place and what is picked would else go whenever another tab is looked at. What the page
      // may do is given at once, since VS Code loads the page, still empty, for each later change.
      const options = { ...mayDo(), retainContextWhenHidden: true };
      adopt(
        vscode.window.createWebviewPanel(
          ...([GRAPH_VIEW_TYPE, VIEW_TEXT.title, column, options] as const),
        ),
      );
    } else {
      panel.reveal();
    }
  };
  return {
    filesViewChanged: host.filesViewChanged,
    open,
    showCommit: (worktree, commit) => {
      open();
      host.seek(worktree, commit);
    },
    panel: () => panel,
    ...{ runs: host.runs, rest: host.rest },
    dispose: () => {
      listening.forEach((one) => one.dispose());
      panel?.dispose();
    },
  };
}
