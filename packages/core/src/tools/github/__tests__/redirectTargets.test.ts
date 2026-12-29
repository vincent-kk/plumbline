// filid:contract AC-github-redirect-targets
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { followRedirects } from '../lib/http/followRedirects';
import { sendRequest } from '#core/tools/https-request';

vi.mock('#core/tools/https-request', () => ({ sendRequest: vi.fn() }));

const FROM = 'https://api.github.com/repos/o/r';
const send = vi.mocked(sendRequest);

/** The address asked after a redirect to `location`, or `undefined` when none was. */
async function followed(location: string): Promise<string | undefined> {
  send
    .mockResolvedValueOnce({ status: 302, headers: { location }, body: '' })
    .mockResolvedValue({ status: 200, headers: {}, body: '[]' });
  await followRedirects(
    { method: 'GET', url: new URL(FROM), headers: {} },
    new AbortController().signal,
  );
  return send.mock.calls[1]?.[0].url.href;
}

describe('where a redirect may lead', () => {
  beforeEach(() => send.mockReset());

  it.each([
    ['http://api.github.com/x'],
    ['https://api.github.com:8443/x'],
    ['https://api.github.com./x'],
    ['https://github.com/x'],
    ['https://codeload.github.com/x'],
    ['https://evilgithub.com/x'],
    ['https://api.github.com.evil.example/x'],
    ['https://api.github.com@evil.example/x'],
    ['//evil.example/x'],
    ['/\\evil.example/x'],
  ])('is not %s', async (location) => {
    expect(await followed(location)).toBeUndefined();
  });

  it.each([['/x'], ['//api.github.com/x'], ['HTTPS://API.GitHub.com:443/x']])(
    'is %s',
    async (location) => {
      expect(await followed(location)).toBe('https://api.github.com/x');
    },
  );
});
