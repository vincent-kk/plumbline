// filid:contract AC-extension-review-checkout
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { isolatedEnvironment } from '@plumbline/tools/src/__tests__/helpers/isolatedEnvironment';
import { repositoryState } from '@plumbline/tools/src/__tests__/helpers/repositoryState';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { testWriter } from '@plumbline/tools/src/__tests__/helpers/testWriter';
import { createGraphActions } from '@plumbline/features/graph/actions';
import {
  createGitRunner,
  type GitRunner,
  type Sha,
} from '@plumbline/tools/git';
import { createChangeGate } from '@plumbline/tools/repo';
import { untilOld } from '@plumbline/tools/src/repo/__tests__/helpers/untilOld';
import { branchMergedTwice } from '@plumbline/tools/src/repo/__tests__/helpers/branchMergedTwice';
import { createCheckout } from '../lib/review/createCheckout';
import type { CheckoutTarget } from '../types/checkout';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const DONE = { kind: 'done' };
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** A clone of a server whose number 7 has the branch `feat/x`, or none there when it is of a fork. */
describe('the branch of a pull request, checked out by one press', () => {
  let server: TestRepository;
  let clone: TestRepository;
  let base: string;
  /** The commits of number 7, the oldest first. */
  let commits: string[];
  const onServer = (text: string) => {
    server.run(['switch', '-q', 'feat/x']);
    server.write('b.txt', text);
    const id = server.commit(text);
    server.run(['update-ref', 'refs/pull/7/head', id]);
    server.run(['switch', '-q', 'main']);
    commits.push(id);
    return id;
  };
  beforeEach(() => {
    server = TestRepository.create();
    server.write('a.txt', 'a\n');
    base = server.commit('Base');
    server.run(['branch', 'feat/x']);
    commits = [];
    onServer('one\n');
    const to = server.sibling('clone');
    server.run(['clone', '-q', server.root, to]);
    clone = server.adopt('clone');
  });
  /** What closes the gate of each window. */
  const ends: (() => void)[] = [];
  afterEach(() => {
    ends.splice(0).forEach((end) => end());
    server.dispose();
  });

  const setUp = (
    repository = clone,
    worktree = repository.worktree(),
    environment: Record<string, string> = {},
    runner = testRunner(),
  ) => {
    const { writer } = testWriter(environment);
    const gate = createChangeGate({
      // The system tells nothing, so a test has the files looked at.
      open: () => ({ close: () => undefined, on: () => undefined }),
      onFailure: (error) => {
        throw error;
      },
    });
    ends.push(gate.dispose);
    const kept = new Map<string, unknown>();
    const checkout = createCheckout(
      {
        ...{ runner, writer, gate },
        actions: createGraphActions({ runner, writer, gate }),
      },
      {
        get: <T>(key: string) => kept.get(key) as T | undefined,
        update: async (key, value) => void kept.set(key, value),
      },
    );
    const target = (kind: 'branch' | 'pull'): CheckoutTarget => ({
      ...{ kind, name: kind === 'branch' ? 'feat/x' : 'pr/7' },
      pull: {
        ...{ wt: worktree, remote: 'origin', number: 7 },
        repository: {
          ...{ host: 'github.com', kind: 'github', owner: 'up', repo: 'r' },
        },
      },
      facts: {
        ...{ number: 7, title: 'Work', state: 'open', files: 1 },
        ...{ base: { name: 'main', commit: base }, head: commits.at(-1) ?? '' },
        ...{ additions: 1, deletions: 0 },
      },
    });
    return {
      ...{ checkout, worktree, writer },
      /** Has the gate look at the files, as another view does. */
      check: () => gate.watch(worktree, () => undefined).check(),
      go: (
        to: 'branch' | 'pull' | CheckoutTarget,
        signal = new AbortController().signal,
      ) =>
        checkout.go(worktree, typeof to === 'string' ? target(to) : to, signal),
      here: async () => {
        const { signal } = new AbortController();
        const read = await checkout.read(worktree, signal);
        return read.ok ? read.value : read;
      },
    };
  };
  const follows = 'refs/remotes/origin/feat/x';
  /** Has the server answer late, and tells when it was asked. */
  const slowServer = (seconds: number) => {
    const script = server.sibling('slow.sh');
    const asked = server.sibling('asked');
    const lines = [
      '#!/bin/sh',
      `touch '${asked}'`,
      `sleep ${seconds}`,
      'exec git-upload-pack "$@"',
    ];
    fs.writeFileSync(script, lines.join('\n'), { mode: 0o755 });
    clone.run(['config', 'remote.origin.uploadpack', script]);
    return () => expect.poll(() => fs.existsSync(asked)).toBe(true);
  };

  it('stays where the user went during the fetch', async () => {
    const { go, here } = setUp();
    const isAsked = slowServer(1);
    const press = go('branch');
    await isAsked();
    clone.run(['switch', '-q', '-c', 'hotfix']);
    expect(await press).toEqual({ kind: 'refused', reason: 'changed' });
    expect(await here()).toEqual({ kind: 'branch', name: 'hotfix' });
  });

  it.each(['branch', 'pull'] as const)(
    'is given up while the server does not answer, and leaves the repository free (%s)',
    async (kind) => {
      const { checkout, go, here, worktree, writer } = setUp();
      onServer('two\n');
      const isAsked = slowServer(60);
      const stopping = new AbortController();
      let told = 0;
      await untilOld();
      checkout.watch(worktree, () => (told += 1));
      const press = go(kind, stopping.signal);
      await isAsked();
      stopping.abort();
      expect(await press).toEqual({
        ...{ kind: 'not-fetched', failure: { kind: 'cancelled' } },
      });
      expect(await here()).toMatchObject({ name: 'main' });
      expect(await writer.hold(worktree, async () => 'free')).toEqual({
        ...{ held: true, value: 'free' },
      });
      expect(told).toBeLessThan(2);
    },
  );

  it('has a commit, has it not, or cannot tell where a shallow clone ends before it', async () => {
    const twice = TestRepository.create();
    try {
      const { base: here, depth, head, old } = branchMergedTwice(twice);
      const shallow = twice.adopt('shallow');
      twice.run([
        ...['clone', '-q', `--depth=${depth}`, '--branch=main'],
        ...[`file://${twice.root}`, shallow.root],
      ]);
      shallow.run(['reset', '-q', '--hard', here]);
      const { checkout, worktree } = setUp(shallow);
      const has = (commit = '') => checkout.has(worktree, commit);
      expect(await has(here)).toBe(true);
      expect(await has(head)).toBe(false);
      expect(await has(old[1])).toBeUndefined();
      shallow.run(['fetch', '-q', '--unshallow', 'origin', 'main']);
      expect(await has(old[1])).toBe(true);
    } finally {
      twice.dispose();
    }
  });

  it('is not mistaken for one of its name that follows another remote', async () => {
    const { go } = setUp();
    clone.run(['remote', 'add', 'mine', server.root]);
    clone.run(['fetch', '-q', 'mine']);
    clone.run(['branch', '--track', 'feat/x', 'mine/feat/x']);
    onServer('two\n');
    const before = repositoryState(clone);
    expect(await go('branch')).toEqual({
      ...{ kind: 'refused', reason: 'other-remote' },
    });
    expect(repositoryState(clone)).toEqual(before);
  });

  it('moves no other branch that the user switched to before it was moved on', async () => {
    clone.run(['branch', '--track', 'feat/x', 'origin/feat/x']);
    onServer('two\n');
    const inner = testRunner();
    let hasLeft = false;
    const runner: GitRunner = {
      ...inner,
      run: async (wt, args, options) => {
        const found = await inner.run(wt, args, options);
        const isThere =
          clone.text(['branch', '--show-current']) === 'feat/x' &&
          args.at(-1) === 'HEAD^{commit}';
        if (isThere && !hasLeft) {
          hasLeft = true;
          clone.run(['switch', '-q', 'main']);
        }
        return found;
      },
    };
    const { go } = setUp(clone, clone.worktree(), {}, runner);
    expect(await go('branch')).toEqual({ kind: 'refused', reason: 'changed' });
    expect(hasLeft).toBe(true);
    expect(clone.head()).toBe(base);
    expect(clone.text(['rev-parse', 'feat/x'])).toBe(commits[0]);
  });

  it.each([false, true])(
    'is the newest one also where a fetch leaves the remote-tracking branch as it was (with a local branch: %s)',
    async (isLocal) => {
      const to = server.sibling('single');
      server.run(['clone', '-q', '--single-branch', server.root, to]);
      const single = server.adopt('single');
      single.run(['fetch', '-q', 'origin', `feat/x:${follows}`]);
      if (isLocal) {
        single.run(['branch', '--no-track', 'feat/x', follows]);
      }
      const newest = onServer('two\n');
      const { go, here } = setUp(single);
      expect(await go('branch')).toEqual(DONE);
      expect(await here()).toEqual({ kind: 'branch', name: 'feat/x' });
      expect(single.head()).toBe(newest);
    },
  );

  it('keeps no change from the views while the commits of a fork are fetched', async () => {
    const runner = createGitRunner({
      ...{ environment: isolatedEnvironment(), processorCount: 10 },
    });
    const { check, checkout, go, worktree } = setUp(
      ...([clone, clone.worktree(), {}, runner] as const),
    );
    onServer('two\n');
    const isAsked = slowServer(60);
    const stopping = new AbortController();
    let told = 0;
    await untilOld();
    checkout.watch(worktree, () => (told += 1));
    const press = go('pull', stopping.signal);
    await isAsked();
    expect(told).toBe(0);
    clone.run(['branch', 'of-a-terminal']);
    check();
    await expect.poll(() => told).toBe(1);
    stopping.abort();
    await press;
  });

  it('is made here and follows the one of the remote, which has moved since the clone', async () => {
    const { go, here } = setUp();
    const newest = onServer('two\n');
    expect(await go('branch')).toEqual(DONE);
    expect(await here()).toEqual({ kind: 'branch', name: 'feat/x', follows });
    expect(clone.head()).toBe(newest);
  });

  it('is moved on when it only lacks commits, and left alone when it has more', async () => {
    const { go } = setUp();
    clone.run(['branch', '--track', 'feat/x', 'origin/feat/x']);
    // It would make a commit of every merge.
    clone.run(['config', 'merge.ff', 'false']);
    const newest = onServer('two\n');
    expect(await go('branch')).toEqual(DONE);
    expect(clone.head()).toBe(newest);
    clone.write('c.txt', 'mine\n');
    const mine = clone.commit('Mine');
    clone.run(['switch', '-q', 'main']);
    expect(await go('branch')).toEqual(DONE);
    expect(clone.head()).toBe(mine);
  });

  it('is switched to and not joined when both have commits of their own', async () => {
    const { go, here } = setUp();
    clone.run(['switch', '-q', 'feat/x']);
    clone.write('c.txt', 'mine\n');
    const mine = clone.commit('Mine');
    clone.run(['switch', '-q', 'main']);
    onServer('two\n');
    expect(await go('branch')).toMatchObject({
      ...{ kind: 'done', notUpdated: expect.stringMatching(/fast-forward/) },
    });
    expect(clone.head()).toBe(mine);
    expect(await here()).toMatchObject({ name: 'feat/x' });
  });

  it('is one by the number for a fork, which is made once and moved on afterwards', async () => {
    const { go, here } = setUp();
    server.run(['branch', '-q', '-m', 'feat/x', 'of-a-fork']);
    clone.run(['remote', 'prune', 'origin']);
    expect(await go('pull')).toEqual(DONE);
    expect(await here()).toEqual({ kind: 'branch', name: 'pr/7' });
    expect(clone.head()).toBe(commits[0]);
    clone.run(['switch', '-q', 'main']);
    server.run(['branch', '-q', '-m', 'of-a-fork', 'feat/x']);
    const newest = onServer('two\n');
    expect(await go('pull')).toEqual(DONE);
    expect(clone.head()).toBe(newest);
  });

  it('is there also in a clone that fetches one branch only, where nothing can be followed', async () => {
    const to = server.sibling('single');
    server.run(['clone', '-q', '--single-branch', server.root, to]);
    const { go, here } = setUp(server.adopt('single'));
    expect(await go('branch')).toEqual(DONE);
    expect(await here()).toEqual({ kind: 'branch', name: 'feat/x' });
  });

  it('takes changes along that are not in the way, and changes nothing when they are', async () => {
    const { go, here } = setUp();
    clone.write('a.txt', 'changed\n');
    expect(await go('branch')).toEqual(DONE);
    expect(repositoryState(clone).files['a.txt']).toBe('changed\n');
    clone.run(['switch', '-q', 'main']);
    clone.write('b.txt', 'not in git\n');
    const before = repositoryState(clone);
    expect(await go('branch')).toMatchObject({
      ...{ kind: 'failed', text: expect.stringMatching(/b\.txt/) },
    });
    expect(repositoryState(clone)).toEqual(before);
    expect(await here()).toMatchObject({ name: 'main' });
  });

  it.each(['C', 'fr_FR.UTF-8'])(
    'says so when changes that git had put away do not fit any more, in the language %s',
    async (language) => {
      const { go } = setUp(clone, clone.worktree(), {
        ...{ LANG: language, LC_ALL: language, LANGUAGE: language.slice(0, 2) },
      });
      clone.run(['switch', '-q', 'feat/x']);
      clone.run(['config', 'merge.autoStash', 'true']);
      clone.write('b.txt', 'mine\n');
      onServer('two\n');
      expect(await go('branch')).toMatchObject({
        ...{ kind: 'done', said: expect.stringMatching(/\S/) },
      });
      expect(clone.text(['stash', 'list'])).not.toBe('');
    },
  );

  it('stays where another worktree has it, in the words of git', async () => {
    const linked = server.adopt('linked');
    const add = ['worktree', 'add', '-q', linked.root, 'feat/x'];
    clone.run(add);
    const { go, here } = setUp();
    expect(await go('branch')).toMatchObject({
      ...{
        kind: 'failed',
        text: expect.stringMatching(/worktree|checked out/),
      },
    });
    expect(await here()).toMatchObject({ name: 'main' });
  });

  it('is checked out in the linked worktree that is read, and in no other', async () => {
    const linked = server.adopt('linked');
    clone.run(['worktree', 'add', '-q', '-b', 'side', linked.root]);
    const commonDir = path.join(clone.root, '.git');
    const { go, here } = setUp(linked, {
      ...{ root: linked.root, commonDir, partialClone: false },
      gitDir: path.join(commonDir, 'worktrees', 'linked'),
    });
    expect(await go('branch')).toEqual(DONE);
    expect(await here()).toMatchObject({ name: 'feat/x' });
    expect(clone.text(['branch', '--show-current'])).toBe('main');
  });

  it('waits for the end of a merge, and of another operation', async () => {
    const { go, worktree, writer } = setUp();
    const busy = await writer.hold(worktree, () => go('branch'));
    expect(busy).toMatchObject({ value: { kind: 'refused', reason: 'busy' } });
    clone.run(['switch', '-q', '-c', 'other']);
    clone.write('a.txt', 'other\n');
    clone.commit('Other');
    clone.run(['switch', '-q', 'main']);
    clone.write('a.txt', 'main\n');
    clone.commit('Main');
    clone.run(['merge', 'other'], { allowFail: true });
    expect(await go('branch')).toEqual({
      ...{ kind: 'refused', reason: 'operation-in-progress' },
    });
  });

  it('changes nothing when the remote does not answer', async () => {
    const { go } = setUp();
    fs.renameSync(server.root, server.sibling('away'));
    const before = repositoryState(clone);
    expect(await go('branch')).toMatchObject({ kind: 'failed' });
    clone.run(['update-ref', '-d', 'refs/remotes/origin/feat/x']);
    commits.push('d'.repeat(40));
    expect(await go('pull')).toMatchObject({ kind: 'not-fetched' });
    expect(repositoryState(clone).head).toEqual(before.head);
    expect(repositoryState(clone).files).toEqual(before.files);
  });

  it('goes back to a branch and to a commit, and says when the branch is gone', async () => {
    const { go, here } = setUp();
    const main = { kind: 'branch', name: 'main' } as const;
    await go('branch');
    expect(await go({ kind: 'back', to: main })).toEqual(DONE);
    expect(await here()).toMatchObject({ name: 'main' });
    const commit = { kind: 'commit', id: base } as const;
    expect(await go({ kind: 'back', to: commit })).toEqual(DONE);
    expect(await here()).toEqual(commit);
    clone.run(['branch', '-D', 'main']);
    expect(await go({ kind: 'back', to: main })).toEqual({
      ...{ kind: 'refused', reason: 'not-found' },
    });
  });

  it('is told to the views once, however many steps it took, and not when nothing was done', async () => {
    const { check, checkout, go, worktree } = setUp();
    clone.run(['branch', '--track', 'feat/x', 'origin/feat/x']);
    onServer('two\n');
    let told = 0;
    await untilOld();
    const watching = checkout.watch(worktree, () => (told += 1));
    await go('branch');
    expect(told).toBe(1);
    await go({ kind: 'back', to: { kind: 'branch', name: 'none' } });
    expect(told).toBe(1);
    const look = async () => {
      check();
      await pause(250);
    };
    await look();
    expect(told).toBe(1);
    const shallow = path.join(clone.root, '.git/shallow');
    fs.writeFileSync(shallow, '');
    await look();
    fs.rmSync(shallow);
    expect(told).toBe(1);
    clone.run(['branch', 'of-a-terminal']);
    await look();
    expect(told).toBe(2);
    watching.dispose();
    clone.run(['branch', 'another']);
    await look();
    expect(told).toBe(2);
  });

  it('is known to be here with its commits and those that were made since, and not elsewhere', async () => {
    const { checkout } = setUp();
    const wt = clone.worktree();
    const head = commits.at(-1) as Sha;
    clone.run(['fetch', '-q', 'origin', 'feat/x']);
    expect(await checkout.has(wt, head)).toBe(false);
    clone.run(['checkout', '-q', '--detach', head]);
    expect(await checkout.has(wt, head)).toBe(true);
    clone.write('b.txt', 'mine\n');
    clone.commit('Mine');
    expect(await checkout.has(wt, head)).toBe(true);
    expect(await checkout.has(wt, 'f'.repeat(40) as Sha)).toBe(false);
  });

  it('keeps the way back of each worktree', () => {
    const { checkout, worktree } = setUp();
    const other = { ...worktree, gitDir: '/other/.git' };
    const place = { on: 'feat/x', from: { kind: 'commit', id: base } } as const;
    checkout.keepBefore(worktree, place);
    expect(checkout.before(worktree)).toEqual(place);
    expect(checkout.before(other)).toBeUndefined();
    checkout.keepBefore(worktree);
    expect(checkout.before(worktree)).toBeUndefined();
  });
});
