// filid:contract AC-extension-github-events
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { testRunner } from '@plumbline/core/src/__tests__/helpers/countingRunner';
import { createMemoryCacheStore } from '@plumbline/core/src/tools/cache-store/lib/memory/createMemoryCacheStore';
import { createPullRequests } from '../lib/github/createPullRequests';
import { concernsGithub } from '../lib/settings/concernsGithub';

const seen = vi.hoisted(() => ({
  calls: [] as string[],
  hosts: [] as unknown[],
  warnings: [] as string[],
  change: (_: { provider: { id: string } }): void => undefined,
}));
vi.mock('vscode', () => ({
  authentication: {
    onDidChangeSessions: (listener: typeof seen.change) => {
      seen.change = listener;
      return { dispose: () => undefined };
    },
  },
  window: {
    showWarningMessage: (text: string) => seen.warnings.push(text),
    showInformationMessage: () => undefined,
  },
}));
vi.mock('@plumbline/core/tools/github', async (original) => ({
  ...(await original<object>()),
  createGithubClient: () => ({
    sessionsChanged: () => seen.calls.push('sessions'),
    forgetTokens: () => seen.calls.push('tokens'),
    retryMissingTokens: () => seen.calls.push('missing tokens'),
    signIn: async () => 'vscode',
    pulls: () => seen.calls.push('pulls'),
    openedPull: () => seen.calls.push('opened'),
    authSource: (api: unknown) => void seen.hosts.push(api),
    dispose: () => undefined,
  }),
}));
vi.mock('@plumbline/core/tools/pr-trace', () => ({
  createPullTracer: () => ({
    forget: () => seen.calls.push('answers'),
    dispose: () => undefined,
  }),
}));

const create = (enterpriseHosts: string[] = []) =>
  createPullRequests({
    runner: testRunner(),
    store: createMemoryCacheStore(),
    settings: () => ({
      hosts: { enterpriseHosts, sshHostAliases: {} },
      accountOf: () => undefined,
    }),
    mayLookUp: () => true,
    commits: { read: async () => ({ ok: true, value: new Map() }) },
    showsPictures: () => true,
    isTest: true,
    environment: {},
    home: '/me',
    kind: 'macos',
    nowSeconds: () => 0,
    onRequestEnd: () => undefined,
  });

describe('the lookups start again', () => {
  beforeEach(() => {
    for (const list of [seen.calls, seen.hosts, seen.warnings]) {
      list.length = 0;
    }
  });

  it.each([
    ['github', ['sessions', 'answers']],
    ['github-enterprise', ['sessions', 'answers']],
    ['microsoft', []],
  ])('after a change of the sign-ins of %s', (id, calls) => {
    create();
    seen.change({ provider: { id } });
    expect(seen.calls).toEqual(calls);
  });

  it('after a changed setting, which also names the unusable hosts', () => {
    create(['a.b.ghe.com']).settingsChanged();
    expect(seen.calls).toEqual(['tokens', 'answers']);
    expect(seen.warnings).toHaveLength(1);
  });

  it('after automatic lookups were turned on or off, with the same tokens', () => {
    create().mayLookUpChanged();
    expect(seen.calls).toEqual(['answers']);
  });

  it('after the sign-in command', async () => {
    await create().signIn();
    expect(seen.calls).toEqual(['missing tokens', 'answers']);
  });

  it('with a sign-in made in a terminal at every question of the reviewer', () => {
    const { reviewClient } = create();
    const repository = {
      host: 'github.com',
      kind: 'github',
      owner: 'o',
      repo: 'r',
    } as const;
    void reviewClient.pulls(repository, { whose: 'all', state: 'open' });
    void reviewClient.openedPull(repository, 7);
    expect(seen.calls).toEqual(
      ['pulls', 'opened'].flatMap((name) => ['missing tokens', name]),
    );
  });

  it.each([
    ['plumbline.github', true],
    ['github-enterprise', true],
    ['plumbline.codeLens', false],
  ])('when the setting %s changes: %s', (section, expected) => {
    const affectsConfiguration = (name: string) => name === section;
    expect(concernsGithub({ affectsConfiguration })).toBe(expected);
  });

  it('and tell the source of a host by its kind', () => {
    const { pullRequests } = create();
    pullRequests.authSource('github.com');
    pullRequests.authSource('ghe.example');
    expect(seen.hosts).toEqual([
      { host: 'github.com', kind: 'github' },
      { host: 'ghe.example', kind: 'enterprise' },
    ]);
  });
});
