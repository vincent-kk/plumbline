// filid:contract AC-github-built-in-token
import { describe, expect, it } from 'vitest';
import { readBuiltInToken } from '../lib/auth/readBuiltInToken';
import type { ApiHost, BuiltInSignIn, SessionDialog } from '../types/auth';

const GITHUB: ApiHost = { host: 'github.com', kind: 'github' };
const A: ApiHost = { host: 'a.example', kind: 'enterprise' };
const B: ApiHost = { host: 'b.example', kind: 'enterprise' };

/** A sign-in whose session and server settings the test sets. */
function signIn(
  accountLabel: string,
  servers: readonly string[] | (() => readonly string[]),
) {
  const asked: [string, SessionDialog][] = [];
  const fake: BuiltInSignIn = {
    readSession: async (provider, dialog) => {
      asked.push([provider, dialog]);
      return { accessToken: 'session-token', accountLabel };
    },
    enterpriseServers: () =>
      typeof servers === 'function' ? servers() : servers,
  };
  return { fake, asked };
}

describe("VS Code's own sign-in", () => {
  it('uses a github.com session as it is, silently unless asked', async () => {
    const { fake, asked } = signIn('ann', []);
    expect(await readBuiltInToken(fake, GITHUB, 'never')).toBe('session-token');
    expect(await readBuiltInToken(fake, GITHUB, 'if-needed')).toBe(
      'session-token',
    );
    expect(asked).toEqual([
      ['github', 'never'],
      ['github', 'if-needed'],
    ]);
  });

  it('gives no token without a session or when the dialog is closed', async () => {
    const { fake } = signIn('ann', []);
    const none = { ...fake, readSession: async () => undefined };
    const closed = {
      ...fake,
      readSession: () => Promise.reject(new Error('cancelled')),
    };
    expect(await readBuiltInToken(none, GITHUB, 'never')).toBeUndefined();
    expect(await readBuiltInToken(closed, GITHUB, 'if-needed')).toBeUndefined();
  });

  it.each([
    ['the one server', 'ann - a.example', ['https://A.example/'], A],
    [
      'the one server with its port',
      'ann - a.example:8443',
      ['https://a.example:8443'],
      { ...A, host: 'a.example:8443' },
    ],
  ])('uses an Enterprise session of %s', async (_, label, servers, api) => {
    const { fake, asked } = signIn(label, servers);
    expect(await readBuiltInToken(fake, api, 'never')).toBe('session-token');
    expect(asked).toEqual([['github-enterprise', 'never']]);
  });

  it.each([
    ['no server is named', []],
    ['two servers are named', ['https://a.example', 'https://b.example']],
    ['another server is named', ['https://b.example']],
    ['the port differs', ['https://a.example:8443']],
    ['the server is not https', ['http://a.example']],
    ['the server has a path', ['https://a.example/github']],
    ['the address hides another host', ['https://a.example@b.example']],
  ])('asks for no Enterprise session when %s', async (_, servers) => {
    const { fake, asked } = signIn('ann - a.example', servers);
    expect(await readBuiltInToken(fake, A, 'never')).toBeUndefined();
    expect(asked).toEqual([]);
  });

  it('refuses a session when the settings changed while it was read', async () => {
    let servers = ['https://a.example'];
    const { fake } = signIn('ann - a.example', () => servers);
    const changing: BuiltInSignIn = {
      ...fake,
      readSession: async (...args) => {
        servers = ['https://b.example'];
        return fake.readSession(...args);
      },
    };
    expect(await readBuiltInToken(changing, A, 'never')).toBeUndefined();
  });

  it('never gives the token of server A for B right after the settings changed', async () => {
    const { fake } = signIn('ann - a.example', ['https://b.example']);
    expect(await readBuiltInToken(fake, B, 'never')).toBeUndefined();
  });

  it('refuses a label that does not end in exactly its server', async () => {
    for (const label of [
      'ann',
      'ann - xa.example',
      'ann -a.example',
      'ann - a.example - b.example',
      'ann - a.example:8443',
    ]) {
      const { fake } = signIn(label, ['https://a.example']);
      expect(await readBuiltInToken(fake, A, 'never'), label).toBeUndefined();
    }
  });
});
