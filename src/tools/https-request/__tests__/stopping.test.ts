// filid:contract AC-https-request-stopping
import { getEventListeners } from 'node:events';
import * as http from 'node:http';
import * as net from 'node:net';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sendRequest } from '../lib/sendRequest';
import { silentProxy } from './helpers/silentProxy';

let proxy: ReturnType<typeof silentProxy>;
beforeEach(() => (proxy = silentProxy()));
afterEach(() => proxy.dispose());

const ask = (address: string, signal: AbortSignal) =>
  sendRequest(
    { method: 'POST', url: new URL(address), headers: {}, body: 'text' },
    signal,
  );

it.each(['https://made-up.invalid/', 'http://127.0.0.1:1/'])(
  'ends while no connection comes, and sends nothing on a later one: %s',
  async (address) => {
    const stop = new AbortController();
    const asked = ask(address, stop.signal);
    expect(proxy.waiting).toHaveLength(1);
    stop.abort();
    await expect(asked).rejects.toMatchObject({ code: 'ABORT_ERR' });
    const late = new net.Socket();
    const written = vi.spyOn(late, 'write');
    proxy.waiting[0]?.(null, late);
    await new Promise((done) => setTimeout(done, 20));
    expect(written).not.toHaveBeenCalled();
    late.destroy();
  },
);

it('begins nothing when it was given up before', async () => {
  await expect(
    ask('https://made-up.invalid/', AbortSignal.abort()),
  ).rejects.toMatchObject({ code: 'ABORT_ERR' });
  expect(proxy.waiting).toEqual([]);
});

it('leaves no listener at the signal of a request that ended', async () => {
  proxy.dispose();
  const server = http.createServer((_request, response) => response.end('ok'));
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as net.AddressInfo;
  const { signal } = new AbortController();
  expect(await ask(`http://127.0.0.1:${port}/`, signal)).toMatchObject({
    ...{ status: 200, body: 'ok' },
  });
  await expect.poll(() => getEventListeners(signal, 'abort').length).toBe(0);
  server.closeAllConnections();
  server.close();
});
