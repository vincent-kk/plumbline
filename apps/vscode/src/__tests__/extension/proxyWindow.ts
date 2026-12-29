// Window check of card gh-11: the requests of the `github` module, bundled as the extension
// is, go through the proxy of VS Code's settings and always check the server's certificate.
// Its servers have names under `.example`, because VS Code sends `localhost` and `127.0.0.1`
// past the proxy; only the proxy of this check knows where they are. The session starts
// with the proxy in its settings: VS Code remembers per host that it needed none, so a
// proxy set later does not reach a host that was asked before.
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as https from 'node:https';
import * as net from 'node:net';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { createSender } from '@plumbline/core/src/tools/github/lib/client/createSender';
import { readUntil } from './windowHelpers';

/** The variable that turns certificate checks off for a whole process. */
const NO_TLS_CHECK = 'NODE_TLS_REJECT_UNAUTHORIZED';

/** How a request to a server with an unknown certificate ends. */
const REFUSED = /^(DEPTH_ZERO_SELF_SIGNED_CERT|ERR_TLS_CERT_UNCHECKED)$/;

/** One TLS server with the paths and the authorization values it was asked with. */
interface TlsServer {
  readonly port: number;
  readonly seen: string[];
  readonly authorizations: (string | undefined)[];
  connections: number;
  /** The connections that resumed an earlier TLS session. */
  resumed: number;
  close(): void;
}

const listen = async (server: net.Server, port = 0): Promise<number> => {
  await new Promise<void>((done) => server.listen(port, '127.0.0.1', done));
  return (server.address() as net.AddressInfo).port;
};

/** Starts a server with the certificate `name` of `folder`. */
async function startTls(folder: string, name: string): Promise<TlsServer> {
  const server = https.createServer(
    {
      key: fs.readFileSync(path.join(folder, `${name}.key`)),
      cert: fs.readFileSync(path.join(folder, `${name}.cert`)),
    },
    (request, response) => {
      state.seen.push(request.url ?? '');
      state.authorizations.push(request.headers.authorization);
      const moved = {
        '/moved': '/ok',
        '/elsewhere': 'https://other.example/ok',
      }[request.url ?? ''];
      if (request.url !== '/never') {
        response.writeHead(moved === undefined ? 200 : 302, {
          ...(moved === undefined ? {} : { location: moved }),
          // A client that resumes the TLS session shows itself on the next connection.
          ...(request.url === '/closed' ? { connection: 'close' } : {}),
        });
        response.end('[]');
      }
    },
  );
  const state = {
    port: await listen(server),
    seen: [] as string[],
    authorizations: [] as (string | undefined)[],
    connections: 0,
    resumed: 0,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
  server.on('secureConnection', (socket) => {
    state.connections += 1;
    state.resumed += socket.isSessionReused() ? 1 : 0;
  });
  return state;
}

/**
 * Sends requests of the product's sender through the proxy that VS Code's settings name.
 * @param folder - Holds `trusted`, whose certificate this session was started to trust, and
 *   `unknown`, each as a `.key` and a `.cert` file.
 * @param proxyPort - The port in the `http.proxy` setting this session was started with;
 *   this check starts the proxy there.
 */
export async function checkProxyWindow(
  folder: string,
  proxyPort: number,
  measure: (line: string) => void,
): Promise<void> {
  const trusted = await startTls(folder, 'trusted');
  const other = await startTls(folder, 'trusted');
  const unknown = await startTls(folder, 'unknown');
  const ports = new Map([
    ['trusted.example:443', trusted.port],
    ['other.example:443', other.port],
    ['unknown.example:443', unknown.port],
  ]);
  const tunnels: string[] = [];
  const sockets = new Set<net.Socket>();
  const proxy = http.createServer((_, response) => {
    response.writeHead(501);
    response.end();
  });
  proxy.on('connect', (request, client: net.Socket) => {
    const target = request.url ?? '';
    tunnels.push(target);
    const port = ports.get(target);
    if (port === undefined) {
      client.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
      return;
    }
    const server = net.connect(port, '127.0.0.1', () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      server.pipe(client).pipe(server);
    });
    for (const socket of [client, server]) {
      sockets.add(socket);
      socket.on('error', () => socket.destroy());
    }
  });
  const sender = createSender();
  const before = process.env[NO_TLS_CHECK];
  const ask = async (address: string, signal?: AbortSignal) => {
    const url = new URL(address);
    const headers = { Authorization: 'Bearer made-up' };
    const answer = await sender.send({ method: 'GET', url, headers }, signal);
    return answer.ok
      ? String(answer.value.status)
      : 'reason' in answer.error
        ? answer.error.reason
        : answer.error.kind;
  };
  const send = (host: string, target: string, signal?: AbortSignal) =>
    ask(`https://${host}.example${target}`, signal);
  try {
    await listen(proxy, proxyPort);
    assert.equal(
      vscode.workspace.getConfiguration('http').get('proxy'),
      `http://127.0.0.1:${proxyPort}`,
      'the session was not started with the proxy',
    );

    const plain = await send('trusted', '/ok');
    // VS Code's own requests pass this proxy too.
    const own = tunnels.filter((target) => ports.has(target));
    measure(`proxy: answer ${plain}, tunnels ${JSON.stringify(own)}`);
    const connected = trusted.connections;
    const repeated: string[] = [];
    for (let n = 0; n < 5; n++) {
      repeated.push(await send('trusted', '/ok'));
    }
    measure(`proxy: ${trusted.connections - connected} connections for 5`);
    const moved = await send('trusted', '/moved');
    const elsewhere = await send('trusted', '/elsewhere');
    const refused = await send('unknown', '/ok');
    process.env[NO_TLS_CHECK] = '0';
    const refusedAnyway = await send('unknown', '/ok');
    measure(
      `proxy: moved ${moved}, elsewhere ${elsewhere}, unknown certificate ${refused}, with ${NO_TLS_CHECK}=0 ${refusedAnyway}`,
    );
    // Another extension may do this for a company certificate; the loosest state of both.
    https.globalAgent.options.rejectUnauthorized = false;
    const loosened = await send('unknown', '/ok');
    // VS Code sends to this address without the proxy.
    const direct = await ask(`https://127.0.0.1:${unknown.port}/ok`);
    delete https.globalAgent.options.rejectUnauthorized;
    measure(`proxy: loosened agent ${loosened}, without the proxy ${direct}`);
    // Past the proxy again, to a trusted server that ends each connection.
    const again = () => ask(`https://127.0.0.1:${trusted.port}/closed`);
    const inRow: string[] = [];
    for (let n = 0; n < 8; n++) {
      inRow.push(await again());
    }
    const atOnce = await Promise.all(Array.from({ length: 8 }, again));
    measure(`proxy: direct in a row ${inRow.join(' ')}`);
    measure(`proxy: direct at once ${atOnce.join(' ')}`);
    measure(`proxy: ${trusted.resumed} resumed of ${trusted.connections}`);
    const abort = new AbortController();
    const cancelled = send('trusted', '/never', abort.signal);
    await readUntil(() => trusted.seen.includes('/never'), Boolean);
    abort.abort();

    assert.equal(plain, '200', 'a request through the proxy failed');
    assert.deepEqual(own, ['trusted.example:443'], 'the proxy was not used');
    assert.deepEqual(repeated, Array(5).fill('200'));
    assert.equal(moved, '200', 'a redirect on the same server failed');
    assert.equal(elsewhere, '302', 'a redirect to another server was followed');
    assert.deepEqual(other.seen, [], 'a redirect reached another server');
    assert.equal(refused, 'DEPTH_ZERO_SELF_SIGNED_CERT');
    assert.equal(refusedAnyway, 'DEPTH_ZERO_SELF_SIGNED_CERT');
    assert.match(loosened, REFUSED);
    assert.match(direct, REFUSED);
    assert.deepEqual(unknown.authorizations, [], 'a token left unchecked');
    assert.deepEqual([...inRow, ...atOnce], Array(16).fill('200'));
    // Here a resumed session still shows its certificate; in plain Node it shows none.
    assert.equal(trusted.resumed, 0, 'a TLS session was resumed');
    assert.equal(await cancelled, 'cancelled');
  } finally {
    if (before === undefined) {
      delete process.env[NO_TLS_CHECK];
    } else {
      process.env[NO_TLS_CHECK] = before;
    }
    delete https.globalAgent.options.rejectUnauthorized;
    sender.dispose();
    [trusted, other, unknown].forEach((server) => server.close());
    sockets.forEach((socket) => socket.destroy());
    proxy.close();
  }
}
