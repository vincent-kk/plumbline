// filid:contract AC-extension-github
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiHost } from '@plumbline/core/tools/github';
import type { AuthSource } from '@plumbline/core/src/tools/github/types/auth';
import { connectionFor } from '../lib/github/connectionFor';
import { createBuiltInSignIn } from '../lib/github/createBuiltInSignIn';
import { createHostWarning } from '../lib/github/createHostWarning';
import { signInToGithub } from '../lib/github/signInToGithub';

const host = vi.hoisted(() => ({
  asked: [] as unknown[],
  session: undefined as unknown,
  settings: {} as Record<string, unknown>,
  picks: [] as string[][],
  picked: undefined as string | undefined,
  warnings: [] as string[],
  messages: [] as string[],
}));
vi.mock('vscode', () => ({
  authentication: {
    getSession: async (...args: unknown[]) => {
      host.asked.push(args);
      return host.session;
    },
  },
  workspace: {
    getConfiguration: (section: string) => ({
      get: (key: string) => host.settings[`${section}.${key}`],
    }),
  },
  window: {
    showQuickPick: async (items: string[]) => {
      host.picks.push(items);
      return host.picked;
    },
    showWarningMessage: (text: string) => host.warnings.push(text),
    showInformationMessage: (text: string) => host.messages.push(text),
  },
}));

beforeEach(() => {
  for (const list of [host.asked, host.picks, host.warnings, host.messages]) {
    list.length = 0;
  }
  host.session = undefined;
  host.settings = {};
  host.picked = undefined;
});

describe("VS Code's sign-in", () => {
  it('is read silently, and shows its dialog only when asked to', async () => {
    const signIn = createBuiltInSignIn();
    expect(await signIn.readSession('github', 'never')).toBeUndefined();
    host.session = { accessToken: 't', account: { id: '1', label: 'ann' } };
    expect(await signIn.readSession('github-enterprise', 'if-needed')).toEqual({
      accessToken: 't',
      accountLabel: 'ann',
    });
    await signIn.readSession('github', 'always');
    expect(host.asked).toEqual([
      ['github', ['repo'], { silent: true }],
      ['github-enterprise', ['repo'], { createIfNone: true }],
      ['github', ['repo'], { forceNewSession: true }],
    ]);
  });

  it('names each server of its settings once', () => {
    const signIn = createBuiltInSignIn();
    expect(signIn.enterpriseServers()).toEqual([]);
    host.settings = {
      'github-enterprise.uri': 'https://a.example',
      'github-enterprise.uris': ['https://a.example', 'https://b.example', 4],
    };
    expect(signIn.enterpriseServers()).toEqual([
      'https://a.example',
      'https://b.example',
    ]);
    host.settings = { 'github-enterprise.uri': '' };
    expect(signIn.enterpriseServers()).toEqual([]);
  });
});

describe('the sign-in command', () => {
  const run = async (entries: string[], source?: AuthSource) => {
    const asked: ApiHost[] = [];
    const signIn = async (api: ApiHost) => {
      asked.push(api);
      return source;
    };
    await signInToGithub({ signIn }, entries);
    return asked;
  };

  it('signs in to github.com when no other host is registered', async () => {
    const api = { host: 'github.com', kind: 'github' };
    expect(await run(['bad host'], 'vscode')).toEqual([api]);
    expect(host.picks).toEqual([]);
    expect(host.messages).toEqual(['Signed in to github.com.']);
    expect(await run([])).toEqual([api]);
    expect(host.warnings).toEqual([
      'Not signed in to github.com. Or sign in with the GitHub CLI: gh auth login --hostname github.com',
    ]);
  });

  it('asks for the host otherwise, and does nothing without a choice', async () => {
    expect(await run(['GHE.example'])).toEqual([]);
    expect(host.picks).toEqual([['github.com', 'ghe.example']]);
    host.picked = 'ghe.example';
    expect(await run(['GHE.example'], 'vscode')).toEqual([
      { host: 'ghe.example', kind: 'enterprise' },
    ]);
  });
});

describe('the registered hosts that cannot be used', () => {
  it('are named once, and again when others are', () => {
    const warn = createHostWarning();
    warn(['ghe.example']);
    warn(['ghe.example', 'https://a.example', 'b/c']);
    warn(['https://a.example', 'b/c']);
    warn([]);
    warn(['b/c']);
    warn(['b/c']);
    const text =
      'Plumbline ignores these entries of plumbline.github.enterpriseHosts:';
    expect(host.warnings).toEqual([
      `${text} https://a.example, b/c`,
      `${text} b/c`,
    ]);
  });
});

/** Who has the `gh`, and on which system. */
const USER = { home: '/me', kind: 'macos' } as const;

describe('the connection', () => {
  const API = { host: 'github.com', kind: 'github' } as const;

  it('uses the environment, the fixed paths and the documented addresses', () => {
    const environment = {
      PATH: '/bin',
      PLUMBLINE_TEST_API: 'http://127.0.0.1:1',
      PLUMBLINE_TEST_GH_FOLDER: '/nowhere',
    };
    const connection = connectionFor(false, { ...USER, environment });
    expect(connection.gh).toEqual({
      environment,
      fixedPaths: ['/opt/homebrew/bin/gh', '/usr/local/bin/gh'],
    });
    const onWindows = connectionFor(false, {
      ...{ environment: { ProgramFiles: 'C:\\P' }, home: 'C:\\me' },
      kind: 'windows',
    });
    expect(onWindows.gh.fixedPaths).toEqual([
      ...['C:\\P\\GitHub CLI\\gh.exe', 'C:\\me\\scoop\\shims\\gh.exe'],
    ]);
    expect(connection.addressesOf).toBeUndefined();
  });

  it('reads nothing of this machine in a test and stays on it', async () => {
    host.session = { accessToken: 't', account: { id: '1', label: 'ann' } };
    const environment = { PATH: '/bin', GH_PATH: '/bin/gh', GH_TOKEN: 'x' };
    const closed = connectionFor(true, { ...USER, environment });
    expect(closed.gh).toEqual({ environment: { PATH: '' }, fixedPaths: [] });
    expect(
      await closed.builtIn.readSession('github', 'if-needed'),
    ).toBeUndefined();
    expect(host.asked).toEqual([]);
    expect(closed.addressesOf?.(API).rest).toBe('http://127.0.0.1:9');
    const named = connectionFor(true, {
      ...USER,
      environment: {
        ...environment,
        PLUMBLINE_TEST_GH_FOLDER: '/fake',
        PLUMBLINE_TEST_API: 'http://127.0.0.1:81',
      },
    });
    expect(named.gh.environment).toEqual({ PATH: '/fake' });
    expect(named.addressesOf?.(API)).toEqual({
      rest: 'http://127.0.0.1:81',
      graphql: 'http://127.0.0.1:81/graphql',
    });
  });

  it('takes no server but one of this machine in a test', () => {
    for (const address of [
      'https://api.github.com',
      'https://127.0.0.1:81',
      'http://127.0.0.1',
      'http://127.0.0.1:81@evil.example',
      'http://127.0.0.1:81/path',
      'http://127.0.0.1.evil.example:81',
      'http://localhost:81',
      'see http://127.0.0.1:81',
      'http://127a0.0.1:81',
    ]) {
      const connection = connectionFor(true, {
        ...{ ...USER, environment: { PLUMBLINE_TEST_API: address } },
      });
      expect(connection.addressesOf?.(API), address).toEqual({
        rest: 'http://127.0.0.1:9',
        graphql: 'http://127.0.0.1:9/graphql',
      });
    }
  });
});
