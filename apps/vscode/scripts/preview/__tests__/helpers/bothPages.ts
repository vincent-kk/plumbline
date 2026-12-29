import * as vscode from 'vscode';
import { pageFixture } from '#vscode/features/graph/host/__tests__/helpers/pageFixture';
import type { HostMessage, PageMessage } from '#vscode/features/graph/host';
import type { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { attachPage } from '../../app/graph/host/attachPage';
import {
  createGraphHost,
  type HostChoice,
} from '../../app/graph/host/createGraphHost';
import { madeUpOf } from './madeUpOf';

/** A page that speaks with a host and keeps what it is told. */
export interface Page {
  readonly told: readonly HostMessage[];
  last<K extends HostMessage['kind']>(
    kind: K,
  ): Extract<HostMessage, { readonly kind: K }> | undefined;
  /** Says it about the graph on the screen, and waits until the host rests. */
  say(kind: PageMessage['kind'], more?: object): Promise<void>;
  /** Has the host look for a commit that another view named. */
  seek(commit: string, title: string): Promise<void>;
  /** Waits until the host rests again after what it does by itself. */
  rest(): Promise<void>;
  close(): void;
}

/** The pull request of the newest commit. */
export const NUMBER = 7;

/** Opens a repository with the host of the product. */
async function realPage(repository: TestRepository): Promise<Page> {
  const { graph, host, last, ready, said, say } = await pageFixture([
    repository,
  ]);
  const { commitPieces, pulls, quiet, vscode: settings } = host;
  settings.onSettings = graph.filesViewChanged;
  pulls.traces.set(repository.head(), {
    ...{ isStored: true, grade: 'open', number: NUMBER },
    url: `https://github.com/o/r/pull/${NUMBER}`,
  });
  // The lenses tell what a commit is, in which this host has no part.
  const { open } = commitPieces.pieces;
  commitPieces.pieces.open = (...asked) => {
    setTimeout(() => {
      commitPieces.say(1);
      commitPieces.say(1, { files: [], total: 0 });
    });
    return open(...asked);
  };
  return {
    ...{ told: said, last, rest: quiet, close: graph.close },
    seek: async (commit) => {
      graph.seek(repository.worktree(), commit);
      await quiet();
    },
    say: async (kind, more) =>
      kind === 'ready' ? ready() : void (await say(kind, more)),
  };
}

/** Opens the same one with the host of the preview, in the webview of a scene. */
async function madeUpPage(
  repository: TestRepository,
  choice: HostChoice,
): Promise<Page> {
  const told: HostMessage[] = [];
  let hear = (_message: object): void => undefined;
  const webview: vscode.Webview = {
    ...{ html: '', options: {}, cspSource: 'https://csp.invalid' },
    asWebviewUri: (uri) => uri,
    postMessage: async (message) => told.push(message) > 0,
    onDidReceiveMessage: (listener) => {
      hear = listener;
      return { dispose: () => undefined };
    },
  };
  const pulls = new Map([
    [repository.head(), { number: NUMBER, state: 'open' as const }],
  ]);
  const shown = { ...(await madeUpOf(repository)), pulls };
  const host = createGraphHost(shown, choice, 0);
  attachPage(webview, vscode.Uri.file('/dist'), host);
  const last: Page['last'] = <K extends HostMessage['kind']>(kind: K) =>
    told.findLast(
      (one): one is Extract<HostMessage, { kind: K }> => one.kind === kind,
    );
  const rest = () => new Promise<void>((done) => setTimeout(done));
  let request = 0;
  return {
    ...{ told, last, rest, close: () => undefined },
    seek: async (_, title) => {
      host
        .tell(`seek ${title}`)
        .forEach((one) => void webview.postMessage(one));
      await rest();
    },
    say: async (kind, more = {}) => {
      request += 1;
      const { token } = last('opened') ?? {};
      const { graph } = last('place') ?? {};
      hear({ token, request, graph, kind, ...more });
      await rest();
    },
  };
}

/** Shows a repository to two pages, each of which has said that it can hear. */
export async function bothPages(
  repository: TestRepository,
  choice: HostChoice,
): Promise<{ readonly real: Page; readonly madeUp: Page }> {
  const madeUp = await madeUpPage(repository, choice);
  await madeUp.say('ready');
  return { madeUp, real: await realPage(repository) };
}
