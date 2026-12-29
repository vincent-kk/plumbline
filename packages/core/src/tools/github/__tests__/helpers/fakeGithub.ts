import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ApiAddresses } from '../../constants/api';

/** One request the fake server got. */
export interface SeenRequest {
  readonly method: string;
  readonly path: string;
  readonly headers: http.IncomingHttpHeaders;
  readonly body: string;
}

/** What the fake server answers; `never` keeps the request open. */
export type FakeAnswer =
  | 'never'
  | {
      readonly status?: number;
      readonly headers?: Readonly<Record<string, string>>;
      /** Sent as JSON, or as it is when it is text. */
      readonly body?: unknown;
      /** How long it waits before it answers. */
      readonly afterMs?: number;
    };

/**
 * Starts a server on this machine that stands in for a GitHub API. No test of this module
 * reaches any other host.
 * @param answer - Called for every request, in order.
 * @param listenAt - A free port; any free one when omitted.
 */
export async function fakeGithub(
  answer: (request: SeenRequest, index: number) => FakeAnswer,
  listenAt = 0,
) {
  const seen: SeenRequest[] = [];
  const server = http.createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const one: SeenRequest = {
        method: request.method ?? '',
        path: request.url ?? '',
        headers: request.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      };
      seen.push(one);
      const given = answer(one, seen.length - 1);
      if (given === 'never') {
        return;
      }
      const { status = 200, headers = {}, body = '', afterMs = 0 } = given;
      const send = () => {
        response.writeHead(status, headers);
        response.end(typeof body === 'string' ? body : JSON.stringify(body));
      };
      if (afterMs === 0) {
        send();
      } else {
        setTimeout(send, afterMs);
      }
    });
  });
  await new Promise<void>((resolve) =>
    server.listen(listenAt, '127.0.0.1', () => resolve()),
  );
  const { port } = server.address() as AddressInfo;
  const origin = `http://127.0.0.1:${port}`;
  const addresses: ApiAddresses = {
    rest: origin,
    graphql: `${origin}/graphql`,
  };
  return {
    origin,
    addresses,
    seen,
    dispose: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
