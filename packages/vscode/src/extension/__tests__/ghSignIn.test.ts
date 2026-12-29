// filid:contract AC-extension-gh-sign-in
import { afterEach, describe, expect, it, vi } from 'vitest';
import { testRunner } from '@plumbline/core/src/__tests__/helpers/countingRunner';
import { createMemoryCacheStore } from '@plumbline/core/src/tools/cache-store/lib/memory/createMemoryCacheStore';
import { fakeGh } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGh';
import { fakeGithub } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';
import { historyFixture } from '@plumbline/core/src/tools/pr-trace/__tests__/helpers/historyFixture';
import { createPullRequests } from '../lib/github/createPullRequests';

vi.mock('vscode', () => ({
  authentication: { onDidChangeSessions: () => ({ dispose: () => undefined }) },
  window: { showWarningMessage: () => undefined },
}));

describe('a sign-in with gh in a terminal', () => {
  const ends: (() => void)[] = [];
  afterEach(() => ends.splice(0).forEach((end) => end()));

  it.each(['the next request of the user', 'the sign-in command'])(
    'is noticed by %s',
    async (way) => {
      const history = historyFixture();
      const { repository, wt } = history;
      const commit = repository.head();
      repository.run(['config', 'remote.origin.url', 'https://github.com/o/r']);
      repository.run(['update-ref', 'refs/remotes/origin/main', commit]);
      const server = await fakeGithub(() => ({ body: [] }));
      const gh = fakeGh({ tokens: { 'github.com': 'token' } });
      const controls = createPullRequests({
        runner: testRunner(),
        store: createMemoryCacheStore(),
        settings: () => ({
          hosts: { enterpriseHosts: [], sshHostAliases: {} },
          accountOf: () => undefined,
        }),
        mayLookUp: () => true,
        commits: { read: async () => ({ ok: true, value: new Map() }) },
        showsPictures: () => true,
        isTest: true,
        home: '/me',
        kind: 'macos',
        environment: {
          PLUMBLINE_TEST_API: server.origin,
          PLUMBLINE_TEST_GH_FOLDER: `${gh.folder}/bin`,
        },
        nowSeconds: () => 1_800_000_000,
        onRequestEnd: () => undefined,
      });
      ends.push(controls.dispose, server.dispose, gh.dispose, history.dispose);
      const { pullRequests } = controls;
      const trace = () => pullRequests.get(wt, commit);
      pullRequests.watch('a', wt, [commit]);
      await expect.poll(() => trace()?.circumstance).toBe('auth-required');
      gh.onPath();
      if (way === 'the sign-in command') {
        await controls.signIn();
      } else {
        pullRequests.ask(wt, commit);
      }
      await expect.poll(() => trace()?.grade).toBe('none');
    },
  );
});
