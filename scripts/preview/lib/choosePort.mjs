import * as net from 'node:net';
import { HOST } from './paths.mjs';

/** The port something can listen on now, or undefined when `wanted` is taken; 0 wants any. */
const tryPort = (wanted) =>
  new Promise((done, fail) => {
    const server = net.createServer();
    server.once('error', (error) =>
      error.code === 'EADDRINUSE' ? done(undefined) : fail(error),
    );
    server.listen(wanted, HOST, () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });

/**
 * Chooses a port of this machine that nothing listens on.
 *
 * @param wanted - The port to take when it is free; any port when omitted.
 */
export const choosePort = async (wanted = 0) =>
  (await tryPort(wanted)) ?? tryPort(0);
