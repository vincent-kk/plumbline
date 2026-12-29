// Asks the pages of a window, by the port for debugging that a script opens for its session.
import * as http from 'node:http';

/** One document of the window, as Chromium lists it. */
interface Target {
  readonly url: string;
  readonly webSocketDebuggerUrl: string;
}

/**
 * How long a page may take to answer. That of VS Code is always there and answers once it moves again: with a thousand files it
 * stood still for four seconds on one Mac of GitHub, and did not answer within five on a slower one. A webview can be gone.
 */
const LIMIT_MS = { webview: 15_000, window: 90_000 } as const;
/** What the addresses of the pages begin with. */
const ADDRESSES = {
  webview: 'vscode-webview://',
  /** VS Code's own page, with the editors and their buttons. */
  window: 'vscode-file://',
} as const;

/** Gives the documents of the window. Its own connection keeps it from VS Code's handling of proxies. */
const targetsOf = (port: number): Promise<readonly Target[]> =>
  new Promise((resolve, reject) => {
    const from = { host: '127.0.0.1', port, path: '/json/list', agent: false };
    http
      .get(from, (answer) => {
        const parts: Buffer[] = [];
        answer.on('data', (part: Buffer) => parts.push(part));
        answer.on('end', () =>
          resolve(JSON.parse(Buffer.concat(parts).toString())),
        );
      })
      .on('error', reject);
  });

/** Has a document do one thing; nothing when the document went or does not answer. */
const ask = (
  address: string,
  method: string,
  params: object,
  limitMs: number,
): Promise<unknown> =>
  new Promise((resolve) => {
    const socket = new WebSocket(address);
    const end = (value?: unknown) => {
      clearTimeout(timer);
      socket.close();
      resolve(value);
    };
    const timer = setTimeout(end, limitMs);
    socket.onopen = () =>
      socket.send(JSON.stringify({ id: 1, method, params }));
    socket.onmessage = ({ data }) => end(JSON.parse(String(data)).result);
    socket.onerror = () => end();
    socket.onclose = () => end();
  });

/**
 * Has every page of a kind do one thing, and gives what each of them answers.
 * @param port - The port for debugging of this window.
 * @param method - One of the protocol of Chromium's tools, such as `Runtime.evaluate`.
 */
export async function askPages(
  port: number,
  method: string,
  params: object = {},
  kind: keyof typeof ADDRESSES = 'webview',
): Promise<readonly unknown[]> {
  const pages = (await targetsOf(port)).filter(({ url }) =>
    url.startsWith(ADDRESSES[kind]),
  );
  return Promise.all(
    pages.map((page) =>
      ask(page.webSocketDebuggerUrl, method, params, LIMIT_MS[kind]),
    ),
  );
}
