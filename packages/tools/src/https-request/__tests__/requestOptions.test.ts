// filid:contract AC-https-request-options
import * as http from 'node:http';
import * as https from 'node:https';
import * as net from 'node:net';
import * as tls from 'node:tls';
import { describe, expect, it, vi } from 'vitest';
import { sendRequest } from '../lib/sendRequest';
import { whenServerChecked } from '../lib/whenServerChecked';

vi.mock('node:https', async (load) => {
  const actual = await load<typeof https>();
  return { ...actual, request: vi.fn(actual.request) };
});
vi.mock('node:http', async (load) => {
  const actual = await load<typeof http>();
  return { ...actual, request: vi.fn(actual.request) };
});

describe('the options of a request', () => {
  it.each([
    ['https', https.request],
    ['http', http.request],
  ])('name no agent for %s, and demand the check', async (scheme, request) => {
    // Nothing listens on port 1, so the request ends without reaching a server.
    const url = new URL(`${scheme}://127.0.0.1:1/`);
    const { signal } = new AbortController();
    await expect(
      sendRequest({ method: 'GET', url, headers: {} }, signal),
    ).rejects.toMatchObject({ code: 'ECONNREFUSED' });
    const options = vi.mocked(request).mock.calls.at(-1)?.[1];
    expect(options).not.toHaveProperty('agent');
    expect(options).toMatchObject({ rejectUnauthorized: true });
  });

  it('trust no connection without TLS for https', () => {
    const verdicts: boolean[] = [];
    whenServerChecked(new net.Socket(), 'a.example', (isTrusted) =>
      verdicts.push(isTrusted),
    );
    expect(verdicts).toEqual([false]);
  });

  it('compare the certificate with an IPv6 address without its brackets', () => {
    const socket: tls.TLSSocket = Object.create(tls.TLSSocket.prototype, {
      authorized: { value: true },
      getPeerCertificate: {
        value: () => ({
          subject: {},
          subjectaltname: 'IP Address:0:0:0:0:0:0:0:1',
        }),
      },
    });
    const verdicts: boolean[] = [];
    for (const host of ['[::1]', '[::2]']) {
      whenServerChecked(socket, host, (isTrusted) => verdicts.push(isTrusted));
    }
    expect(verdicts).toEqual([true, false]);
  });
});
