// filid:contract AC-https-request-bytes
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, it } from 'vitest';
import { requestBytes } from '../lib/requestBytes';

const servers: http.Server[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    server.close();
  }
});

/** Asks a server of this machine that answers so. */
const ask = async (answer: http.RequestListener, bytesMax: number) => {
  const server = http.createServer(answer);
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  const url = new URL(`http://127.0.0.1:${port}/`);
  const { signal } = new AbortController();
  return requestBytes({ method: 'GET', url, headers: {} }, signal, bytesMax);
};

it('gives the bytes as they came, up to the limit itself', async () => {
  const sent = Buffer.from([0xff, 0xd8, 0x00, 0x80]);
  const { body, status } = await ask((_, response) => response.end(sent), 4);
  expect([status, [...body]]).toEqual([200, [0xff, 0xd8, 0x00, 0x80]]);
});

it('ends an answer that grows past the limit, without waiting for its end', async () => {
  let isClosed = false;
  const endless: http.RequestListener = (_, response) => {
    response.once('close', () => (isClosed = true));
    response.write(Buffer.alloc(5));
  };
  await expect(ask(endless, 4)).rejects.toMatchObject({ code: 'EMSGSIZE' });
  await expect.poll(() => isClosed).toBe(true);
});
