import * as vscode from 'vscode';
import { ICON_FONTS } from '#vscode/tools/page-kit';
import { writePage } from '@plumbline/core/tools/safe-text';
import { FOCUS_SUFFIX, REVIEWER_VIEW } from '../../constants/views';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import type { ToHost } from '../../types/toHost';
import type { ToPage } from '../../types/toPage';
import { readPageMessage } from './readPageMessage';
import { reviewShell } from './reviewShell';

/** The script of the page, in its folder. */
const SCRIPT = 'review.js';

/** The view that the page of the reviewer is in. */
export interface ReviewView extends vscode.Disposable {
  /** Tells the page something, if there is one. It is the one way to the page. */
  post(message: ToPage): void;
  /** Brings the view to the front, and makes its page when there is none yet. */
  focus(): Promise<void>;
  /** Whether the user sees a page that can hear. A hidden one is ended by VS Code, and one that is loading hears nothing yet. */
  isSeen(): boolean;
}

/**
 * Registers the view.
 * @param hear - Called with what the page says, once it is read.
 * @param onSight - Called when the view comes into sight.
 * @param onAway - Called when it goes out of sight, which ends its page.
 */
export function createReviewView(
  { folder, style }: Pick<ReviewDependencies, 'folder' | 'style'>,
  hear: (message: ToHost) => void,
  onSight: () => void,
  onAway: () => void,
): ReviewView {
  let view: vscode.WebviewView | undefined;
  /** The page has said that it is there. */
  let isListening = false;
  const draw = ({ webview }: vscode.WebviewView) => {
    const root = folder();
    const addressOf = (file: string) =>
      webview.asWebviewUri(vscode.Uri.joinPath(root, file)).toString();
    webview.options = { enableScripts: true, localResourceRoots: [root] };
    writePage(
      webview,
      reviewShell({
        ...{ nonce: crypto.randomUUID(), cspSource: webview.cspSource },
        style,
        scriptAddress: addressOf(SCRIPT),
        fontAddress: addressOf(ICON_FONTS.usual),
        ownFontAddress: addressOf(ICON_FONTS.own),
      }),
    );
  };
  const registered = vscode.window.registerWebviewViewProvider(REVIEWER_VIEW, {
    resolveWebviewView: (opened) => {
      view = opened;
      isListening = false;
      opened.webview.onDidReceiveMessage((value: unknown) => {
        const message = readPageMessage(value);
        if (message !== undefined) {
          isListening ||= message.kind === 'ready';
          hear(message);
        }
      });
      opened.onDidChangeVisibility(() => {
        if (opened.visible) {
          onSight();
        } else {
          isListening = false;
          onAway();
        }
      });
      opened.onDidDispose(() => {
        if (view === opened) {
          view = undefined;
          isListening = false;
        }
        onAway();
      });
      draw(opened);
      onSight();
    },
  });
  return {
    post: (message) => void view?.webview.postMessage(message),
    isSeen: () => view?.visible === true && isListening,
    focus: async () => {
      await vscode.commands.executeCommand(REVIEWER_VIEW + FOCUS_SUFFIX);
    },
    dispose: () => registered.dispose(),
  };
}
