import * as vscode from 'vscode';

/** A tab of VS Code that the test shows, hides and closes, with what the page was sent. */
export function fakePanel() {
  const sent: { kind: string }[] = [];
  const heard: ((value: unknown) => void)[] = [];
  const turned: (() => void)[] = [];
  const closed: (() => void)[] = [];
  const listen = (to: ((value: never) => void)[]) => (listener: never) => {
    to.push(listener);
    return { dispose: () => undefined };
  };
  const calls: string[] = [];
  const panel = {
    visible: true,
    webview: {
      html: '',
      options: {},
      cspSource: 'https://csp.invalid',
      asWebviewUri: (uri: vscode.Uri) => uri,
      postMessage: async (message: { kind: string }) => sent.push(message) > 0,
      onDidReceiveMessage: listen(heard),
    },
    onDidChangeViewState: listen(turned),
    onDidDispose: listen(closed),
    reveal: () => calls.push('reveal'),
    dispose: () => {
      calls.push('dispose');
      closed.splice(0).forEach((listener) => listener());
    },
  };
  return {
    ...{ panel, calls },
    /** The kinds that were sent since the last time, each once. */
    kinds: () => [...new Set(sent.splice(0).map(({ kind }) => kind))],
    last: (kind: string) => sent.findLast((one) => one.kind === kind),
    say: (value: unknown) => heard.forEach((listener) => listener(value)),
    turn: (visible: boolean) => {
      panel.visible = visible;
      turned.forEach((listener) => listener());
    },
  };
}
