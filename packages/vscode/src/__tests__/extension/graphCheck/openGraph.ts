// The tab of the graph in a window test, with a page that draws nothing: it says back what it hears, and to the host
// what the test says.
import * as assert from 'node:assert/strict';
import * as vscode from 'vscode';
import type { createGraphTab } from '#vscode/features/graph/host';
import { pause } from '../windowHelpers';

export type Message = { readonly kind: string } & Readonly<
  Record<string, unknown>
>;

/** Waits until something is there. */
export async function until<T>(
  what: string,
  find: () => T | undefined,
  heard: readonly Message[] = [],
): Promise<T> {
  for (let waited = 0; ; waited += 25) {
    const found = find();
    if (found !== undefined) {
      return found;
    }
    if (waited >= 20_000) {
      const said = heard.map((one) => JSON.stringify(one).slice(0, 200));
      assert.fail(`${what} did not come after\n${said.join('\n')}`);
    }
    await pause(25);
  }
}

/**
 * Opens the tab, and gives what its page hears. The page says all that it heard back, so a time has the way there and
 * back in it.
 */
export async function openGraph() {
  const tab = await vscode.commands.executeCommand<
    ReturnType<typeof createGraphTab>
  >('plumbline.test.graph');
  const from = performance.now();
  tab.open();
  const heard: Message[] = [];
  /** When something was said for the first time, in milliseconds since the tab was opened. */
  const firstTimes = new Map<string, number>();
  const note = (kind: string) => {
    if (!firstTimes.has(kind)) {
      firstTimes.set(kind, performance.now() - from);
    }
  };
  /** What the page keeps, also when the test forgets what it heard. */
  let token: unknown;
  let graph: unknown;
  const panel = tab.panel();
  assert.ok(panel, 'the graph has no tab');
  panel.webview.onDidReceiveMessage((value: Message) => {
    note(value.kind);
    if (value.kind === 'check:heard') {
      const message = value.message as Message;
      heard.push(message);
      note(message.kind);
      token = message.kind === 'opened' ? message.token : token;
      graph = message.kind === 'place' ? message.graph : graph;
    }
  });
  const last = (kind: string) => heard.findLast((one) => one.kind === kind);
  let request = 0;
  const say = (kind: string, more: object = {}) => {
    request += 1;
    const value = { token, request, graph, kind, ...more };
    void panel.webview.postMessage({ kind: 'check:say', value });
    return request;
  };
  return {
    ...{ tab, panel, heard, last, say, firstTimes },
    since: () => performance.now() - from,
    /** Says something and gives the answer. */
    ask: async (kind: string, more: object = {}) => {
      const own = say(kind, more);
      return until(`an answer to ${kind}`, () =>
        heard.findLast((one) => one.request === own && one.state !== 'reading'),
      );
    },
    whole: (rows: number) =>
      until(`a graph of ${rows} rows`, () => {
        const state = last('state')?.state as Message | undefined;
        return (state?.reading === 'whole' && state.rows === rows) || undefined;
      }),
  };
}
