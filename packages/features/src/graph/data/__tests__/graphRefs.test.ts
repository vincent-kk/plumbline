// filid:contract AC-graph-data-refs
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { oddName } from '@plumbline/tools/src/__tests__/helpers/oddName';
import type { GitRunner } from '@plumbline/tools/git';
import {
  countingRunner,
  testRunner,
} from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { readGraphRefs } from '../lib/refs/readGraphRefs';

const JAN_1 = Date.UTC(2026, 0, 1) / 1000;

describe('the references of the graph', () => {
  let repository: TestRepository;
  let one: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', 'one\n');
    one = repository.commit('One');
  });
  afterEach(() => repository.dispose());

  const read = async (from = repository, runner = testRunner()) => {
    const refs = await readGraphRefs(runner, from.worktree());
    if (!refs.ok) {
      throw new Error(refs.error.kind);
    }
    return refs.value;
  };

  it('are the local branches with their time and what they follow', async () => {
    repository.write('a.txt', 'two\n');
    const two = repository.commit('Two');
    repository.run(['remote', 'add', 'origin', '/nowhere']);
    repository.run(['update-ref', 'refs/remotes/origin/main', one]);
    const follow = (branch: string, merge: string, remote = 'origin') => {
      repository.run(['config', `branch.${branch}.remote`, remote]);
      repository.run([
        'config',
        `branch.${branch}.merge`,
        `refs/heads/${merge}`,
      ]);
    };
    repository.run(['branch', 'gone', one]);
    repository.run(['branch', 'local', one]);
    follow('main', 'main');
    follow('gone', 'deleted');
    follow('local', 'main', '.');
    const { head, branches } = await read();
    expect(head).toEqual({ kind: 'branch', name: 'main', commit: two });
    expect(branches).toEqual([
      {
        ref: 'refs/heads/gone',
        name: 'gone',
        commit: one,
        committedAt: JAN_1 + 60,
        upstream: {
          ref: 'refs/remotes/origin/deleted',
          there: { remote: 'origin', ref: 'refs/heads/deleted' },
        },
      },
      {
        ref: 'refs/heads/local',
        name: 'local',
        commit: one,
        committedAt: JAN_1 + 60,
        upstream: { ref: 'refs/heads/main' },
      },
      {
        ref: 'refs/heads/main',
        name: 'main',
        commit: two,
        committedAt: JAN_1 + 120,
        upstream: {
          ref: 'refs/remotes/origin/main',
          there: { remote: 'origin', ref: 'refs/heads/main' },
          isPushPlace: true,
        },
      },
    ]);
  });

  it('tell what a remote has under the name that a branch follows, which can be another one', async () => {
    const there: [string, string][] = [
      ['origin', '+refs/pull/*/head:refs/remotes/origin/pr/*'],
      ['team', '+refs/heads/*:refs/remotes/mirror/*'],
      ['team', '+refs/heads/fix/*:refs/remotes/team/*'],
    ];
    there.forEach(([remote, fetch]) => {
      repository.run(['config', `remote.${remote}.url`, '/nowhere']);
      repository.run(['config', '--add', `remote.${remote}.fetch`, fetch]);
    });
    const names = { a: 'refs/pull/5/head', b: 'refs/heads/x' };
    Object.entries(names).forEach(([branch, merge], at) => {
      repository.run(['branch', branch]);
      const remote = there[at]?.[0] ?? '';
      repository.run(['config', `branch.${branch}.remote`, remote]);
      repository.run(['config', `branch.${branch}.merge`, merge]);
    });
    const { branches } = await read();
    expect(branches.map(({ name, upstream }) => [name, upstream])).toEqual([
      [
        'a',
        {
          ref: 'refs/remotes/origin/pr/5',
          there: { remote: 'origin', ref: 'refs/pull/5/head' },
        },
      ],
      [
        'b',
        {
          ref: 'refs/remotes/mirror/x',
          there: { remote: 'team', ref: 'refs/heads/x' },
        },
      ],
      ['main', undefined],
    ]);
  });

  it('tell the remote of a branch, also with a slash in its name or without an address', async () => {
    repository.run(['remote', 'add', 'team/fork', '/nowhere']);
    // git refuses to add it beside the other, and reads one that is there.
    repository.run(['config', 'remote.team.url', '/nowhere']);
    repository.run(['remote', 'add', 'origin', '/nowhere']);
    for (const name of [
      'team/fork/fix/a',
      'origin/fix/a',
      'removed/b',
      'trunk',
    ]) {
      repository.run(['update-ref', `refs/remotes/${name}`, one]);
    }
    repository.run([
      'symbolic-ref',
      'refs/remotes/origin/HEAD',
      'refs/remotes/origin/fix/a',
    ]);
    // A tag with a message is not a commit, also where branches are kept.
    repository.run(['tag', '-a', '-m', 'V', 'v']);
    repository.run(['update-ref', 'refs/remotes/origin/v', 'refs/tags/v']);
    const { remoteBranches } = await read();
    expect(
      remoteBranches.map(({ ref, remote, name }) => [ref, remote, name]),
    ).toEqual([
      ['refs/remotes/origin/fix/a', 'origin', 'fix/a'],
      ['refs/remotes/removed/b', 'removed', 'b'],
      ['refs/remotes/team/fork/fix/a', 'team/fork', 'fix/a'],
      ['refs/remotes/trunk', '', 'trunk'],
    ]);
  });

  it('lead from a tag to its commit, and leave out a tag of anything else', async () => {
    repository.run(['tag', 'light']);
    repository.run(['tag', '-a', '-m', 'Message', 'noted']);
    repository.run(['tag', '-a', '-m', 'Message', 'nested', 'noted']);
    repository.run(['tag', 'tree', 'HEAD^{tree}']);
    repository.run(['tag', '-a', '-m', 'Message', 'noted-tree', 'HEAD^{tree}']);
    expect((await read()).tags).toEqual([
      { name: 'light', commit: one },
      { name: 'nested', commit: one },
      { name: 'noted', commit: one },
    ]);
  });

  it('hold each stash with the commit it was made on, the newest first', async () => {
    const stash = (...options: string[]) => {
      repository.tick();
      repository.run(['stash', 'push', '-q', ...options]);
      return repository.text(['rev-parse', 'refs/stash']);
    };
    repository.write('a.txt', 'work\n');
    repository.write('new.txt', '');
    const first = stash('-u', '-m', 'My work');
    repository.write('a.txt', 'other\n');
    const second = stash();
    repository.run(['config', 'log.date', 'iso']);
    const short = one.slice(0, 7);
    expect((await read()).stashes).toEqual([
      {
        name: 'stash@{0}',
        message: `WIP on main: ${short} One`,
        commit: second,
        parent: one,
      },
      {
        name: 'stash@{1}',
        message: 'On main: My work',
        commit: first,
        parent: one,
      },
    ]);
  });

  it('are none of a tool', async () => {
    for (const name of ['refs/tool/x', 'refs/notes/x', 'refs/pull/1/head']) {
      repository.run(['update-ref', name, one]);
    }
    const { branches, remoteBranches, tags, stashes } = await read();
    expect([branches.length, remoteBranches, tags, stashes]).toEqual([
      1,
      [],
      [],
      [],
    ]);
  });

  it('tell a head without a branch, and a branch without a commit', async () => {
    repository.run(['checkout', '-q', '--detach']);
    expect((await read()).head).toEqual({ kind: 'detached', commit: one });
    repository.run(['checkout', '-q', '--orphan', 'new/start']);
    expect((await read()).head).toEqual({ kind: 'unborn', name: 'new/start' });
  });

  it('tell the other worktree that has a branch', async () => {
    const name = oddName('a\nplace');
    const place = repository.sibling(name);
    repository.run(['worktree', 'add', '-q', place, '-b', 'there']);
    const here = await read();
    expect(here.branches.map((one) => [one.name, one.otherWorktree])).toEqual([
      ['main', undefined],
      ['there', place],
    ]);
    const there = await read(repository.adopt(name));
    expect(there.head).toMatchObject({ kind: 'branch', name: 'there' });
    expect(there.branches.map(({ otherWorktree }) => otherWorktree)).toEqual([
      repository.root,
      undefined,
    ]);
  });

  it.each([['--detach'], ['--orphan', 'new']])(
    'are read in background calls that end with the read, also after checkout %s',
    async (...options) => {
      repository.run(['checkout', '-q', ...options]);
      repository.run(['remote', 'add', 'origin', '/nowhere']);
      repository.run(['update-ref', 'refs/remotes/origin/main', one]);
      repository.run(['update-ref', '--create-reflog', 'refs/stash', one]);
      const inner = testRunner();
      const { signal } = new AbortController();
      const seen: unknown[] = [];
      const note = (call: Parameters<GitRunner['run']>[2]) =>
        seen.push([call?.background, call?.signal === signal]);
      const runner: GitRunner = {
        ...inner,
        run: (wt, args, call) => {
          note(call);
          return inner.run(wt, args, call);
        },
        stream: (wt, args, call) => {
          note(call);
          return inner.stream(wt, args, call);
        },
      };
      await readGraphRefs(runner, repository.worktree(), signal);
      expect(seen.length).toBeGreaterThan(3);
      expect(seen).toEqual(seen.map(() => [true, true]));
    },
  );

  it('are read without a call for what is not there', async () => {
    const { runner, calls } = countingRunner();
    await read(repository, runner);
    // The remotes are read beside the references, before these show whether one has a branch.
    expect(calls.map(([, subcommand]) => subcommand)).toEqual([
      ...['for-each-ref', 'config'],
    ]);
  });

  it('are a failure when the stash cannot be read', async () => {
    repository.write('a.txt', 'kept');
    repository.run(['stash', 'push', '-q']);
    const inner = testRunner();
    const error = { kind: 'cancelled' } as const;
    const runner: GitRunner = {
      ...inner,
      run: async (wt, args, options) =>
        args[0] === 'log' ? { ok: false, error } : inner.run(wt, args, options),
    };
    const refs = await readGraphRefs(runner, repository.worktree());
    expect(refs).toEqual({ ok: false, error });
  });

  it('are a failure when git fails', async () => {
    const wt = { ...repository.worktree(), root: repository.sibling('none') };
    expect(await readGraphRefs(testRunner(), wt)).toMatchObject({ ok: false });
  });
});
