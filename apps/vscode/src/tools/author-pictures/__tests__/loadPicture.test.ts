// filid:contract AC-author-pictures-load
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { requestBytes } from '@plumbline/core/tools/https-request';
import { loadPicture } from '../lib/load/loadPicture';

const HOSTS = [
  { host: 'github.com', kind: 'github' },
  { host: 'ghe.example', kind: 'enterprise' },
] as const;
const ADDRESS = 'https://avatars.githubusercontent.com/u/1';
const PNG = Buffer.from('89504e470d0a1a0a00', 'hex');
const asked = vi.fn<typeof requestBytes>();
const load = (address = ADDRESS, signal = new AbortController().signal) =>
  loadPicture(address, { hosts: HOSTS, request: asked, signal });
const answers = (body: Buffer, status = 200, headers = {}) =>
  asked.mockResolvedValue({ status, headers, body });

describe('a picture that is loaded', () => {
  beforeEach(() => void answers(PNG));
  afterEach(() => {
    vi.useRealTimers();
    asked.mockReset();
  });

  it('is asked for in one size, without anything of the user', async () => {
    expect(await load()).toBe('data:image/png;base64,iVBORw0KGgoA');
    expect(asked).toHaveBeenCalledTimes(1);
    const [request, , bytesMax] = asked.mock.calls[0] ?? [];
    expect(request).toEqual({
      method: 'GET',
      url: new URL('https://avatars.githubusercontent.com/u/1?s=64'),
      headers: {
        Accept: 'image/png, image/jpeg, image/gif, image/webp',
        'User-Agent': 'Plumbline',
      },
    });
    expect(bytesMax).toBe(20_480);
  });

  it('is asked of the servers of the given hosts alone', async () => {
    const own = 'https://ghe.example/avatars/u/5';
    expect(await load(own)).toContain('data:image/png');
    asked.mockClear();
    for (const address of [
      'https://other.example/avatars/u/5',
      'http://avatars.githubusercontent.com/u/1',
      'https://me@avatars.githubusercontent.com/u/1',
      `${ADDRESS}?token=abc`,
      'data:image/png;base64,AAAA',
      '',
    ]) {
      expect(await load(address), address).toBeUndefined();
    }
    expect(asked).not.toHaveBeenCalled();
  });

  it.each([
    ['png', '89504e470d0a1a0a00'],
    ['jpeg', 'ffd8ffe000'],
    ['gif', Buffer.from('GIF87a.').toString('hex')],
    ['gif', Buffer.from('GIF89a.').toString('hex')],
    ['webp', Buffer.from('RIFF\x01\x02\x03\x04WEBP.').toString('hex')],
  ])('is of the kind that its first bytes tell: %s', async (kind, hex) => {
    answers(Buffer.from(hex, 'hex'), 200, { 'content-type': 'text/html' });
    expect(await load()).toMatch(new RegExp(`^data:image/${kind};base64,`));
  });

  it.each([
    '<svg xmlns="http://www.w3.org/2000/svg"/>',
    '<!doctype html>',
    'RIFF....WAVE',
    ' GIF89a',
    '',
  ])('is none when its bytes are of another kind: %j', async (text) => {
    answers(Buffer.from(text), 200, { 'content-type': 'image/png' });
    expect(await load()).toBeUndefined();
  });

  it('is none after a redirect, which is not followed, or a refusal', async () => {
    for (const status of [301, 302, 307, 308, 401, 404, 500]) {
      answers(PNG, status, { location: `${ADDRESS}0` });
      expect(await load(), String(status)).toBeUndefined();
    }
    expect(asked).toHaveBeenCalledTimes(7);
  });

  it('is none when no whole answer came, also of one that is too large', async () => {
    asked.mockRejectedValue(Object.assign(new Error(), { code: 'EMSGSIZE' }));
    expect(await load()).toBeUndefined();
  });

  it('is given up after 10 seconds, and as soon as the caller ends', async () => {
    const stop = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    await load(ADDRESS, stop.signal);
    expect(timeout).toHaveBeenCalledWith(10_000);
    const signal = asked.mock.calls[0]?.[1];
    expect(signal?.aborted).toBe(false);
    stop.abort();
    expect(signal?.aborted).toBe(true);
  });
});
