import * as vscode from 'vscode';
import { ICON_FONTS } from '#vscode/tools/page-kit';
import { writePage, type Html } from '@plumbline/core/tools/safe-text';
import { SIDE_BAR_VIEW } from '../../constants/views';
import type { PageContent, PageMessage } from '../../types/pageMessage';
import { pageShell } from '../page/pageShell';
import { readPageMessage } from './readPageMessage';

/** The drawn view. */
export interface CommitPage extends vscode.Disposable {
  isVisible(): boolean;
  /**
   * Shows a piece in the page, unless it is there already.
   * @param key - Names the commit it is about, for which the page keeps its place.
   */
  show(key: string, drawn: Html): void;
  /** Writes a text beside the name of the view. */
  describe(description: string | undefined): void;
}

/**
 * Registers the page of `Commit Details`. This is the only place that sends one of its pieces to a page.
 * @param folder - Holds the icon fonts, and nothing else the page may read.
 * @param onAct - Called with an act the page names.
 * @param onVisibility - Called when the view comes into sight or leaves it.
 */
export function createCommitPage(
  folder: vscode.Uri,
  onAct: (act: Extract<PageMessage, { kind: 'act' }>) => void,
  onVisibility: () => void,
): CommitPage {
  let view: vscode.WebviewView | undefined;
  let last: { key: string; drawn: Html } | undefined;
  let description: string | undefined;
  /** The one way to the page, so that no plain text gets there as HTML. */
  const post = (content: PageContent) =>
    void view?.webview.postMessage(content);
  const send = () => {
    if (last !== undefined) {
      post({ kind: 'show', key: last.key, html: last.drawn });
    }
  };
  const drawShell = ({ webview }: vscode.WebviewView) => {
    const addressOf = (font: string) =>
      webview.asWebviewUri(vscode.Uri.joinPath(folder, font)).toString();
    const shell = pageShell({
      nonce: crypto.randomUUID(),
      cspSource: webview.cspSource,
      fontAddress: addressOf(ICON_FONTS.usual),
      ownFontAddress: addressOf(ICON_FONTS.own),
    });
    writePage(webview, shell);
  };
  const registered = vscode.window.registerWebviewViewProvider(
    SIDE_BAR_VIEW.commitDetails,
    {
      resolveWebviewView: (opened) => {
        view = opened;
        opened.description = description;
        opened.webview.options = {
          enableScripts: true,
          localResourceRoots: [folder],
        };
        opened.webview.onDidReceiveMessage((value: unknown) => {
          const message = readPageMessage(value);
          if (message?.kind === 'ready') {
            send();
          } else if (message !== undefined) {
            onAct(message);
          }
        });
        opened.onDidChangeVisibility(onVisibility);
        opened.onDidDispose(() => {
          if (view === opened) {
            view = undefined;
            onVisibility();
          }
        });
        drawShell(opened);
        onVisibility();
      },
    },
  );
  return {
    isVisible: () => view?.visible === true,
    show: (key, drawn) => {
      if (last?.key === key && last.drawn === drawn) {
        return;
      }
      last = { key, drawn };
      send();
    },
    describe: (text) => {
      description = text;
      if (view !== undefined) {
        view.description = text;
      }
    },
    dispose: () => registered.dispose(),
  };
}
