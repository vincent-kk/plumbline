import * as http from 'node:http';
import * as https from 'node:https';
import { whenServerChecked } from './whenServerChecked';

/** One request to an API. */
export interface ApiRequest {
  readonly method: 'GET' | 'POST';
  readonly url: URL;
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: string;
}

/** A response read to its end, of whatever kind it is. */
export interface BytesResponse {
  readonly status: number;
  readonly headers: http.IncomingHttpHeaders;
  readonly body: Buffer;
}

/** The host a test server listens on; the only one reached without TLS. */
const LOOPBACK = '127.0.0.1';

/** The code of a connection whose certificate was not verified for the host. */
const UNCHECKED = 'ERR_TLS_CERT_UNCHECKED';

/**
 * Sends one request and reads the whole response. It follows no redirect. It names no agent,
 * because VS Code puts its own in place to follow the user's proxy and the certificates of
 * the system, and lets a given one bypass the proxy (card `gh-11`).
 * @param signal - Destroys the connection of the request.
 * @param bytesMax - The most bytes of the body; a longer one is not read to its end.
 * @returns The response, whatever its status.
 * @throws Error (as a rejection) with a `code` when no whole response came: the network's
 *   own code, `EMSGSIZE` for a body past the limit, `EPROTO` for an address that is
 *   neither `https` nor on this machine, or an abort.
 */
export function requestBytes(
  request: ApiRequest,
  signal: AbortSignal,
  bytesMax: number,
): Promise<BytesResponse> {
  const { url, method, headers, body } = request;
  const isTls = url.protocol === 'https:';
  return new Promise((resolve, reject) => {
    if (!isTls && url.hostname !== LOOPBACK) {
      reject(Object.assign(new Error('not https'), { code: 'EPROTO' }));
      return;
    }
    const abort = () =>
      reject(Object.assign(new Error('aborted'), { code: 'ABORT_ERR' }));
    if (signal.aborted) {
      abort();
      return;
    }
    const options: https.RequestOptions & { session: undefined } = {
      method,
      headers,
      signal,
      // Stated per request: NODE_TLS_REJECT_UNAUTHORIZED=0 changes the default, and VS Code
      // may replace an agent that states it.
      rejectUnauthorized: true,
      // The key alone outranks the session the shared agent remembers: Node shows no
      // certificate on a resumed connection, so its name could not be checked.
      session: undefined,
    };
    const sent = (isTls ? https : http).request(url, options);
    sent.once('error', reject);
    // Node tells of an abort only once there is a connection, which a silent proxy never gives.
    signal.addEventListener('abort', abort, { once: true });
    sent.once('close', () => signal.removeEventListener('abort', abort));
    // A 101 answer closes the connection with neither a response nor an error.
    const lost = () =>
      reject(Object.assign(new Error('closed'), { code: 'ECONNRESET' }));
    sent.once('close', lost);
    sent.once('response', (response) => {
      sent.off('close', lost);
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
        size += chunk.length;
        if (size > bytesMax) {
          response.destroy(
            Object.assign(new Error('body too long'), { code: 'EMSGSIZE' }),
          );
        }
      });
      response.once('error', reject);
      response.once('end', () =>
        resolve({
          status: response.statusCode ?? 0,
          headers: response.headers,
          body: Buffer.concat(chunks),
        }),
      );
    });
    if (!isTls) {
      sent.end(body);
      return;
    }
    // Node sends no header before `end`, so the token waits for the checked connection.
    sent.once('socket', (socket) =>
      whenServerChecked(socket, url.hostname, (isTrusted) => {
        if (isTrusted) {
          sent.end(body);
        } else {
          sent.destroy(
            Object.assign(new Error('unchecked'), { code: UNCHECKED }),
          );
        }
      }),
    );
  });
}
