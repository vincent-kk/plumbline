// filid:contract AC-pr-trace-base
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  countingRunner,
  testRunner,
} from '#tools/__tests__/helpers/countingRunner';
import { dropObject } from '#tools/blame-engine/__tests__/helpers/dropObject';
import type { GitRunner, Sha } from '#tools/git';
import { findBases, type BaseSources } from '../lib/base/findBases';
import { historyFixture, skewedHistory } from './helpers/historyFixture';

/** The reference the pushed commits are judged against. */
const REMOTE_HEAD = 'refs/remotes/origin/HEAD';

describe('the base of a commit', () => {
  let history: ReturnType<typeof historyFixture>;
  beforeEach(() => (history = historyFixture()));
  afterEach(() => history.dispose());

  const setRef = (name: string, id: Sha) =>
    history.repository.run(['update-ref', `refs/remotes/${name}`, id]);
  const point = (name: string, to: string) =>
    history.repository.run([
      'symbolic-ref',
      `refs/remotes/${name}`,
      `refs/remotes/${to}`,
    ]);
  const basesOf = async (
    commits: Sha[],
    sources: BaseSources,
    runner: GitRunner = testRunner(),
  ) => {
    const found = await findBases(runner, history.wt, commits, sources);
    return found.ok ? found.value : found.error;
  };

  it('takes the HEAD of the remote, the default branch, origin and HEAD in this order', async () => {
    const { commit, repository, wt } = history;
    const first = repository.head();
    const ids = ['upstream HEAD', 'default', 'origin HEAD', 'local'].map((t) =>
      commit(t),
    );
    const [one = '', two = '', three = '', head = ''] = ids;
    setRef('upstream/main', one);
    point('upstream/HEAD', 'upstream/main');
    setRef('upstream/trunk', two);
    setRef('origin/main', three);
    point('origin/HEAD', 'origin/main');
    const sources = {
      remote: 'upstream',
      sameAsOrigin: true,
      defaultBranch: 'trunk',
    };
    const base = async (used: BaseSources) => {
      const found = await basesOf([first], used);
      return Array.isArray(found) ? found[0]?.base : found;
    };
    expect(wt.root).toBe(repository.root);
    expect(await base(sources)).toBe(one);
    point('upstream/HEAD', 'upstream/gone');
    expect(await base(sources)).toBe(two);
    expect(await base({ ...sources, defaultBranch: 'none' })).toBe(three);
    expect(await base({ remote: 'upstream', sameAsOrigin: true })).toBe(three);
    expect(await base({ remote: 'upstream', sameAsOrigin: false })).toBe(head);
    expect(await base({})).toBe(head);
  });

  it('gives each commit the first base that contains it', async () => {
    const { commit, repository } = history;
    const pushed = repository.head();
    setRef('origin/main', pushed);
    point('origin/HEAD', 'origin/main');
    history.on('topic', 'main');
    const local = commit('Not pushed');
    history.on('side', 'main');
    const nowhere = commit('On a side branch');
    history.on('topic');
    const sources = { remote: 'origin', sameAsOrigin: true };
    expect(await basesOf([pushed, local, nowhere], sources)).toEqual([
      { base: pushed, reference: REMOTE_HEAD, commits: [pushed], passed: [] },
      {
        base: local,
        reference: 'HEAD',
        commits: [local, nowhere],
        passed: [pushed],
      },
    ]);
    expect(await basesOf([local], sources)).toEqual([
      { base: local, reference: 'HEAD', commits: [local], passed: [pushed] },
    ]);
  });

  it('asks for no further base once every commit has one', async () => {
    const { repository, wt } = history;
    setRef('origin/main', repository.head());
    point('origin/HEAD', 'origin/main');
    const { runner, calls } = countingRunner();
    const commits = [repository.head()];
    await findBases(runner, wt, commits, {
      remote: 'origin',
      sameAsOrigin: true,
    });
    expect(calls.map(([, name]) => name)).toEqual(['rev-parse', 'rev-list']);
  });

  it('gives no base on an unborn branch without remotes', async () => {
    const { repository } = history;
    const commit = repository.head();
    repository.run(['checkout', '-q', '--orphan', 'empty']);
    expect(await basesOf([commit], {})).toEqual([]);
  });

  it('gives a failure of git instead of the next base', async () => {
    const inner = testRunner();
    for (const failing of ['rev-parse', 'rev-list']) {
      const runner: GitRunner = {
        ...inner,
        run: async (wt, args, options) =>
          args[0] === failing
            ? { ok: false, error: { kind: 'killed', signal: 'SIGKILL' } }
            : inner.run(wt, args, options),
      };
      const commits = [history.repository.head()];
      expect(await basesOf(commits, {}, runner)).toMatchObject({
        kind: 'killed',
      });
    }
  });

  it('gives a commit whose clock ran ahead the base that contains it', async () => {
    const { early } = skewedHistory(history.repository, 'origin/main');
    point('origin/HEAD', 'origin/main');
    expect(await basesOf([early], { remote: 'origin' })).toMatchObject([
      { reference: REMOTE_HEAD, commits: [early] },
    ]);
  });

  it('passes over a base whose history git cannot read', async () => {
    const { commit, repository } = history;
    const lost = repository.head();
    const unread = commit('On main');
    setRef('origin/main', unread);
    point('origin/HEAD', 'origin/main');
    repository.run(['checkout', '-q', '--orphan', 'other']);
    const own = commit('Without a parent');
    dropObject(repository, lost, false);
    expect(await basesOf([own], { remote: 'origin' })).toEqual([
      { base: own, reference: 'HEAD', commits: [own], passed: [unread] },
    ]);
  });

  it('passes over a reference to an object the repository lacks', async () => {
    const { repository } = history;
    const file = path.join(repository.root, '.git/refs/remotes/origin/HEAD');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${'d'.repeat(40)}\n`);
    const commit = repository.head();
    expect(await basesOf([commit], { remote: 'origin' })).toMatchObject([
      { base: commit, reference: 'HEAD' },
    ]);
  });

  it('gives the commit of a reference to a tag', async () => {
    const { repository } = history;
    const commit = repository.head();
    repository.run(['tag', '-a', '-m', 'Tagged', 'v1']);
    const tag = repository.text(['rev-parse', 'v1']);
    setRef('origin/HEAD', tag);
    expect(await basesOf([commit], { remote: 'origin' })).toEqual([
      { base: commit, reference: REMOTE_HEAD, commits: [commit], passed: [] },
    ]);
  });

  it('names the first candidate when a later one is the same commit', async () => {
    const { commit, repository } = history;
    const pushed = repository.head();
    setRef('origin/main', pushed);
    point('origin/HEAD', 'origin/main');
    history.on('side', 'main');
    const nowhere = commit('On a side branch');
    history.on('main');
    const sources = { remote: 'origin', sameAsOrigin: true };
    expect(await basesOf([pushed, nowhere], sources)).toEqual([
      {
        base: pushed,
        reference: REMOTE_HEAD,
        commits: [pushed, nowhere],
        passed: [],
      },
    ]);
  });

  it('asks each base once, also under another name', async () => {
    const { commit, repository, wt } = history;
    const pushed = repository.head();
    setRef('origin/main', pushed);
    point('origin/HEAD', 'origin/main');
    history.on('side', 'main');
    const nowhere = commit('On a side branch');
    history.on('main');
    const { runner, calls } = countingRunner();
    const sources = {
      ...{ remote: 'origin', sameAsOrigin: true, defaultBranch: 'main' },
    };
    const found = await findBases(runner, wt, [nowhere], sources);
    expect(found).toEqual({
      ...{ ok: true },
      value: [
        {
          base: pushed,
          reference: REMOTE_HEAD,
          commits: [nowhere],
          passed: [],
        },
      ],
    });
    expect(calls.map(([, name]) => name)).toEqual([
      ...['rev-parse', 'rev-list', 'merge-base', 'rev-parse', 'rev-parse'],
    ]);
  });

  it('leaves a commit that is in none with the last name, also of a base that was asked', async () => {
    const { commit, repository } = history;
    const first = repository.head();
    setRef('up/main', first);
    point('up/HEAD', 'up/main');
    const second = commit('Further');
    setRef('up/trunk', second);
    history.on('side', first);
    const nowhere = commit('On a side branch');
    repository.run(['checkout', '-q', '--detach', first]);
    const sources = { remote: 'up', defaultBranch: 'trunk' };
    expect(await basesOf([nowhere], sources)).toEqual([
      {
        base: first,
        reference: 'refs/remotes/up/HEAD',
        commits: [nowhere],
        passed: [second],
      },
    ]);
    // What is in the base itself was not looked for in the other one.
    const both = await basesOf([first, nowhere], sources);
    expect(both).toMatchObject([
      { base: first, commits: [first], passed: [] },
      { base: first, commits: [nowhere], passed: [second] },
    ]);
  });

  it('asks about four commits at once, and tells of them in their order', async () => {
    const { commit, repository, wt } = history;
    setRef('origin/main', repository.head());
    point('origin/HEAD', 'origin/main');
    history.on('side', 'main');
    const commits = Array.from({ length: 9 }, (_, at) => commit(`Own ${at}`));
    history.on('main');
    const inner = testRunner();
    let [running, most] = [0, 0];
    const failing = new Map<string | undefined, string>();
    const runner: GitRunner = {
      ...inner,
      run: async (given, args, options) => {
        if (args[0] !== 'merge-base') {
          return inner.run(given, args, options);
        }
        running += 1;
        most = Math.max(most, running);
        const signal = failing.get(args[2]);
        // The first one is the last to end.
        await new Promise((done) =>
          setTimeout(done, 5 * (4 - (commits.indexOf(args[2] ?? '') % 4))),
        );
        const answer = await inner.run(given, args, options);
        running -= 1;
        return signal === undefined
          ? answer
          : { ok: false, error: { kind: 'killed', signal } };
      },
    };
    const sources = { remote: 'origin' };
    expect(await findBases(runner, wt, commits, sources)).toMatchObject({
      value: [{ commits }],
    });
    expect(most).toBe(4);
    failing.set(commits[2], 'first').set(commits[3], 'second');
    expect(await findBases(runner, wt, commits, sources)).toMatchObject({
      error: { signal: 'first' },
    });
  });

  it('is a failure when the exact check fails', async () => {
    const { early } = skewedHistory(history.repository, 'origin/main');
    point('origin/HEAD', 'origin/main');
    const inner = testRunner();
    const killed = {
      ok: false,
      error: { kind: 'killed', signal: 'SIGKILL' },
    } as const;
    const runner: GitRunner = {
      ...inner,
      run: async (wt, args, options) =>
        args[0] === 'merge-base' ? killed : inner.run(wt, args, options),
    };
    const sources = { remote: 'origin' };
    expect(await findBases(runner, history.wt, [early], sources)).toEqual(
      killed,
    );
  });

  it('makes background calls that can be cancelled', async () => {
    const { early } = skewedHistory(history.repository, 'origin/main');
    point('origin/HEAD', 'origin/main');
    const options: [unknown, boolean][] = [];
    const { signal } = new AbortController();
    const inner = testRunner();
    const runner: GitRunner = {
      ...inner,
      run: (wt, args, given) => {
        options.push([given?.background, given?.signal === signal]);
        return inner.run(wt, args, given);
      },
    };
    await findBases(runner, history.wt, [early], { remote: 'origin' }, signal);
    expect(options).toEqual([
      [true, true],
      [true, true],
      [true, true],
    ]);
  });
});
