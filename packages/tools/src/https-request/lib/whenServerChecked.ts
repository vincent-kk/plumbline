import type { Socket } from 'node:net';
import * as tls from 'node:tls';

/** Whether the certificate was verified and names the host. */
const isChecked = (socket: tls.TLSSocket, host: string) =>
  socket.authorized &&
  tls.checkServerIdentity(host, socket.getPeerCertificate()) === undefined;

/**
 * Waits until the certificate of a connection was checked. A request cannot rely on its own
 * `rejectUnauthorized`: the options of the shared `https.globalAgent` outrank it, and any
 * extension of the process can change them.
 * @param socket - The connection of a request that has sent nothing yet.
 * @param hostname - The host of its address; an IPv6 address may be in brackets.
 * @param onResult - Called once with the verdict; not called when the connection ends
 *   before its handshake does.
 */
export function whenServerChecked(
  socket: Socket,
  hostname: string,
  onResult: (isTrusted: boolean) => void,
): void {
  if (!(socket instanceof tls.TLSSocket)) {
    onResult(false);
    return;
  }
  const host = hostname.replace(/^\[|\]$/g, '');
  const tell = () => onResult(isChecked(socket, host));
  // Either is set only once the handshake is over.
  if (socket.authorized || socket.authorizationError) {
    tell();
  } else {
    socket.once('secureConnect', tell);
  }
}
