// filid:contract AC-extension-picture-requests
import { beforeEach, expect, it, vi } from 'vitest';
import { testRunner } from '@plumbline/core/src/__tests__/helpers/countingRunner';
import { WORKTREE } from '#vscode/__tests__/helpers/fakeDependencies';
import { authorFigure } from '#vscode/tools/author-pictures/lib/draw/authorFigure';
import { createMemoryCacheStore } from '@plumbline/core/src/tools/cache-store/lib/memory/createMemoryCacheStore';
import { requestBytes } from '@plumbline/core/tools/https-request';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { createPullRequests } from '../lib/github/createPullRequests';

const tracer = vi.hoisted(() => ({
  addresses: new Map<string, string>(),
  change: (_: RepoWorktree): void => undefined,
}));
vi.mock('vscode', () => ({
  authentication: {
    onDidChangeSessions: () => ({ dispose: () => undefined }),
  },
}));
vi.mock('@plumbline/core/tools/pr-trace', () => ({
  createPullTracer: ({ onChange }: { onChange: typeof tracer.change }) => {
    tracer.change = onChange;
    return {
      watch: () => undefined,
      unwatch: () => undefined,
      picture: (_: RepoWorktree, commit: string) =>
        tracer.addresses.get(commit),
      dispose: () => undefined,
    };
  },
}));
vi.mock('@plumbline/core/tools/https-request', async (original) => ({
  ...(await original<object>()),
  requestBytes: vi.fn(),
}));

const [A, B] = ['a'.repeat(40), 'b'.repeat(40)];
const PICTURE = 'https://avatars.githubusercontent.com/u/1';
const OWN = 'https://ghe.example/avatars/u/2';
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const sent = vi.mocked(requestBytes);

const create = (isTest = false, isWanted = true) =>
  createPullRequests({
    runner: testRunner(),
    store: createMemoryCacheStore(),
    settings: () => ({
      hosts: { enterpriseHosts: ['ghe.example'], sshHostAliases: {} },
      accountOf: () => undefined,
    }),
    mayLookUp: () => true,
    commits: { read: async () => ({ ok: true, value: new Map() }) },
    showsPictures: () => isWanted,
    isTest,
    environment: {},
    home: '/me',
    kind: 'macos',
    nowSeconds: () => 0,
    onRequestEnd: () => undefined,
  });

beforeEach(() => {
  sent.mockReset().mockResolvedValue({ status: 200, headers: {}, body: PNG });
  tracer.addresses.clear();
});

it('ask for a picture once the tracer knows its address, and tell the views when it is there', async () => {
  const { dispose, pullRequests } = create();
  const heard: RepoWorktree[] = [];
  pullRequests.onChange((wt) => heard.push(wt));
  pullRequests.watch('file', WORKTREE, [A, B], { showsAuthors: true });
  expect(sent).not.toHaveBeenCalled();
  tracer.addresses.set(A, PICTURE).set(B, OWN);
  tracer.change(WORKTREE);
  expect(sent.mock.calls.map(([{ url }]) => url.href)).toEqual([
    `${PICTURE}?s=64`,
    `${OWN}?s=64`,
  ]);
  expect(heard).toEqual([WORKTREE]);
  expect(pullRequests.picture(WORKTREE, A)).toBe(authorFigure());
  await vi.waitFor(() => expect(heard).toHaveLength(3));
  expect(pullRequests.picture(WORKTREE, A)).not.toBe(authorFigure());
  dispose();
});

it('go only to the hosts of the user, and nowhere while they want none or in a window test', () => {
  tracer.addresses.set(A, 'https://other.example/avatars/u/1');
  tracer.addresses.set(B, PICTURE);
  for (const [isTest, isWanted, commit] of [
    [false, true, A],
    [false, false, B],
    [true, true, B],
  ] as const) {
    const { dispose, pullRequests } = create(isTest, isWanted);
    pullRequests.watch('file', WORKTREE, [commit], { showsAuthors: true });
    dispose();
  }
  expect(sent).not.toHaveBeenCalled();
});

it('end with the extension', () => {
  sent.mockReturnValue(new Promise(() => undefined));
  tracer.addresses.set(A, PICTURE);
  const { dispose, pullRequests } = create();
  pullRequests.watch('file', WORKTREE, [A], { showsAuthors: true });
  const [, signal] = sent.mock.calls[0] ?? [];
  expect(signal?.aborted).toBe(false);
  dispose();
  expect(signal?.aborted).toBe(true);
});
