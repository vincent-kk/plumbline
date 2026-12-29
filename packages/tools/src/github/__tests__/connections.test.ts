// filid:contract AC-github-connections
import * as https from 'node:https';
import * as net from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HTTP_LIMITS } from '../constants/api';
import { createSender } from '../lib/client/createSender';
import { fakeGithub } from './helpers/fakeGithub';
import { selfSigned } from './helpers/selfSigned';

const failed = (reason: string) => ({
  ok: false,
  error: { kind: 'failed', reason },
});

describe('single connections', () => {
  const ends: (() => void)[] = [];
  afterEach(() => {
    vi.unstubAllEnvs();
    ends.splice(0).forEach((end) => end());
  });

  const addressOf = async (server: net.Server, scheme = 'http') => {
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    ends.push(() => server.close());
    const { port } = server.address() as net.AddressInfo;
    return new URL(`${scheme}://127.0.0.1:${port}/`);
  };
  const senderOf = () => {
    const sender = createSender();
    ends.push(sender.dispose);
    return sender;
  };
  /** Sends one request to a server that answers with exactly these bytes. */
  const sendTo = async (bytes: string, isClosed = true) => {
    const url = await addressOf(
      net.createServer((socket) => {
        socket.on('error', () => undefined);
        socket.once('data', () =>
          isClosed ? socket.end(bytes) : socket.write(bytes),
        );
      }),
    );
    return senderOf().send({ method: 'GET', url, headers: {} });
  };

  it.each([['1'], ['0']])(
    'send no token to a self-signed server with NODE_TLS_REJECT_UNAUTHORIZED=%s',
    async (value) => {
      const identity = selfSigned();
      const seen: unknown[] = [];
      const url = await addressOf(
        https.createServer(identity, (request, response) => {
          seen.push(request.headers.authorization);
          response.end('[]');
        }),
        'https',
      );
      vi.stubEnv('NODE_TLS_REJECT_UNAUTHORIZED', value);
      const headers = { Authorization: 'Bearer made-up' };
      const send = () => senderOf().send({ method: 'GET', url, headers });
      expect(await send()).toEqual(failed('DEPTH_ZERO_SELF_SIGNED_CERT'));
      const { options } = https.globalAgent;
      ends.push(() => delete options.rejectUnauthorized);
      options.rejectUnauthorized = false;
      expect(await send()).toEqual(failed('ERR_TLS_CERT_UNCHECKED'));
      options.ca = identity.cert;
      ends.push(() => delete options.ca);
      expect((await send()).ok).toBe(true);
      const other = new URL(url.href.replace('127.0.0.1', 'localhost'));
      options.checkServerIdentity = () => undefined;
      ends.push(() => delete options.checkServerIdentity);
      expect(
        await senderOf().send({ method: 'GET', url: other, headers }),
      ).toEqual(failed('ERR_TLS_CERT_UNCHECKED'));
      expect(seen).toEqual(['Bearer made-up']);
    },
  );

  it.each(['TLSv1.2', 'TLSv1.3'] as const)(
    'to a trusted server that ends each one are all answered, with %s',
    async (version) => {
      const identity = selfSigned();
      const url = await addressOf(
        https.createServer(
          { ...identity, minVersion: version, maxVersion: version },
          (_, response) => {
            response.writeHead(200, { connection: 'close' });
            response.end('[]');
          },
        ),
        'https',
      );
      const { options } = https.globalAgent;
      options.ca = identity.cert;
      ends.push(() => delete options.ca);
      const sender = senderOf();
      const send = async () => {
        const answer = await sender.send({ method: 'GET', url, headers: {} });
        return answer.ok ? answer.value.status : answer.error;
      };
      const inRow: unknown[] = [];
      for (let n = 0; n < 5; n++) {
        inRow.push(await send());
      }
      expect(inRow).toEqual(Array(5).fill(200));
      const atOnce = Array.from({ length: HTTP_LIMITS.atOnce }, send);
      expect(await Promise.all(atOnce)).toEqual(
        Array(HTTP_LIMITS.atOnce).fill(200),
      );
    },
  );

  it('end when the server switches protocols', async () => {
    const answer =
      'HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: x\r\n\r\n';
    expect(await sendTo(answer, false)).toEqual(failed('ECONNRESET'));
  });

  it.each([
    ['the connection', ''],
    ['its length', 'Content-Length: 2\r\n'],
  ])('give a whole body that ends with %s', async (_, header) => {
    expect(
      await sendTo(`HTTP/1.1 200 OK\r\nConnection: close\r\n${header}\r\n[]`),
    ).toMatchObject({ ok: true, value: { status: 200, body: '[]' } });
  });

  it('fail when the body ends early', async () => {
    expect(
      await sendTo('HTTP/1.1 200 OK\r\nContent-Length: 100\r\n\r\n[]'),
    ).toEqual(failed('ECONNRESET'));
  });

  it('to one silent server do not hold up another', async () => {
    const silent = await fakeGithub(() => 'never');
    const live = await fakeGithub(() => ({ body: [] }));
    ends.push(silent.dispose, live.dispose);
    const sender = senderOf();
    const send = (origin: string) =>
      sender.send({ method: 'GET', url: new URL(origin), headers: {} });
    for (let n = 0; n < HTTP_LIMITS.atOnce; n++) {
      void send(silent.origin);
    }
    await expect.poll(() => silent.seen.length).toBe(HTTP_LIMITS.atOnce);
    expect((await send(live.origin)).ok).toBe(true);
  });

  it('are held up to the limit, and a waiting one can be cancelled', async () => {
    const server = await fakeGithub(() => 'never');
    ends.push(server.dispose);
    const sender = senderOf();
    const url = new URL(server.origin);
    const send = (signal?: AbortSignal) =>
      sender.send({ method: 'GET', url, headers: {} }, signal);
    const running = Array.from({ length: HTTP_LIMITS.atOnce }, () => send());
    await expect.poll(() => server.seen.length).toBe(8);
    const abort = new AbortController();
    const waiting = send(abort.signal);
    await new Promise((done) => setTimeout(done, 100));
    expect(server.seen).toHaveLength(HTTP_LIMITS.atOnce);
    abort.abort();
    const cancelled = { ok: false, error: { kind: 'cancelled' } };
    expect(await waiting).toEqual(cancelled);
    sender.dispose();
    expect(await Promise.all(running)).toEqual(running.map(() => cancelled));
    expect(await send()).toEqual(cancelled);
  });
});
