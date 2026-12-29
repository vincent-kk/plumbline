import { vi } from 'vitest';
import * as vscode from 'vscode';
import type { ToPage } from '../../types/toPage';

/** Stands in for the view of VS Code: `open` shows it, and `posted` has what its page was told. */
export function fakeReviewPage() {
  const registered = vi.spyOn(vscode.window, 'registerWebviewViewProvider');
  const posted: ToPage[] = [];
  let hear: (value: unknown) => void = () => undefined;
  let see: () => void = () => undefined;
  let end: () => void = () => undefined;
  const nothing = { dispose: () => undefined };
  const webview = {
    ...{ html: '', cspSource: 'vscode-resource:', options: {} },
    asWebviewUri: (uri: vscode.Uri) => uri,
    postMessage: async (message: ToPage) => posted.push(message),
    onDidReceiveMessage: (listener: typeof hear) => {
      hear = listener;
      return nothing;
    },
  };
  const view = {
    ...{ webview, visible: true },
    onDidChangeVisibility: (listener: () => void) => {
      see = listener;
      return nothing;
    },
    onDidDispose: (listener: () => void) => {
      end = listener;
      return nothing;
    },
  };
  return {
    ...{ posted, webview },
    /** VS Code makes the page, for the first time or anew. */
    open: () => {
      const [, provider] = registered.mock.calls.at(-1) ?? [];
      void provider?.resolveWebviewView(
        ...(Object.values({ view, context: {}, token: {} }) as unknown as [
          vscode.WebviewView,
          vscode.WebviewViewResolveContext,
          vscode.CancellationToken,
        ]),
      );
    },
    /** The page says something, whatever it is. */
    say: (value: unknown) => hear(value),
    setVisible: (isVisible: boolean) => {
      view.visible = isVisible;
      see();
    },
    dispose: () => end(),
  };
}
