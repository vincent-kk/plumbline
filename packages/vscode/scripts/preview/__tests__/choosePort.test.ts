// The address of `preview` stays the same while its port is free. The ports are of this machine.
import * as net from 'node:net';
import { describe, expect, it } from 'vitest';
import { choosePort } from '../lib/choosePort.mjs';

const listen = async () => {
  const server = net.createServer();
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const close = () => new Promise((done) => server.close(done));
  return { port, close };
};

describe('the port of the preview', () => {
  it('is the wanted one while nothing listens on it, and another one otherwise', async () => {
    const { port, close } = await listen();
    const other = await choosePort(port);
    expect(other).not.toBe(port);
    expect(other).toBeGreaterThan(0);
    await close();
    expect(await choosePort(port)).toBe(port);
  });
});
