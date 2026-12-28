import { vi } from 'vitest';
import * as vscode from 'vscode';

/** A view that VS Code opens when the test says so, with what the page was sent. */
export function fakeWebviewView() {
  const shown: { kind: string; key: string; html: string }[] = [];
  const said: ((message: unknown) => void)[] = [];
  const turned: (() => void)[] = [];
  const closed: (() => void)[] = [];
  const listen = (to: ((value: never) => void)[]) => (listener: never) => {
    to.push(listener);
    return { dispose: () => undefined };
  };
  const view = {
    visible: true,
    description: undefined as string | undefined,
    webview: {
      html: '',
      options: {},
      cspSource: 'https://csp.invalid',
      asWebviewUri: (uri: vscode.Uri) => uri,
      postMessage: async (message: (typeof shown)[number]) =>
        shown.push(message) > 0,
      onDidReceiveMessage: listen(said),
    },
    onDidChangeVisibility: listen(turned),
    onDidDispose: listen(closed),
  };
  const registered = vi.spyOn(vscode.window, 'registerWebviewViewProvider');
  const turn = (isVisible: boolean) => {
    view.visible = isVisible;
    turned.forEach((listener) => listener());
  };
  return {
    view,
    shown,
    /** @param opened - Another view, as when the user closed this one and opened it again. */
    open: (opened = view) => {
      const [, provider] = registered.mock.calls[0] ?? [];
      void provider?.resolveWebviewView(
        opened as unknown as vscode.WebviewView,
        { state: undefined },
        {
          isCancellationRequested: false,
          onCancellationRequested: () => ({ dispose: () => undefined }),
        },
      );
    },
    close: () => closed.forEach((listener) => listener()),
    hide: () => turn(false),
    unhide: () => turn(true),
    /** Sends a message as the page would. */
    say: (message: unknown) => said.forEach((listener) => listener(message)),
  };
}
