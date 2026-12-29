// filid:contract AC-graph-actions-followed
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

const DONE = { kind: 'done', done: {} };

describe('what the present branch follows, under a name that settings chose', () => {
  let mine: TestRepository;
  let server: TestRepository;
  beforeEach(() => {
    mine = TestRepository.create();
    mine.write('a.txt', '1');
    mine.commit('One');
    server = serve('server.git');
  });
  afterEach(() => mine.dispose());

  /** Makes a remote repository with the present commit on `main`. */
  const serve = (name: string) => {
    const address = mine.sibling(name);
    mine.run(['clone', '-q', '--bare', '.', address]);
    return mine.adopt(name);
  };
  /** Has a new branch follow a reference of a remote that is one commit further. */
  const follow = (
    { root }: TestRepository,
    given: { remote: string; fetch: string; merge: string },
  ) => {
    const { fetch, merge, remote } = given;
    mine.run(['config', `remote.${remote}.url`, root]);
    mine.run(['config', '--add', `remote.${remote}.fetch`, fetch]);
    const next = mine.text([
      'commit-tree',
      '-p',
      'HEAD',
      '-m',
      'Two',
      'HEAD^{tree}',
    ]);
    mine.run(['push', '-q', root, `${next}:${merge}`]);
    mine.run(['fetch', '-q', remote]);
    mine.run(['checkout', '-q', '-b', 'own']);
    mine.run(['config', 'branch.own.remote', remote]);
    mine.run(['config', 'branch.own.merge', merge]);
    const [upstream, track] = mine
      .text([
        'for-each-ref',
        '--format=%(upstream) %(upstream:track)',
        'refs/heads/own',
      ])
      .split(/ (.*)/);
    expect(track).toBe('[behind 1]');
    return { ref: upstream ?? '', commit: next };
  };

  const PLACES = [
    [
      'a pull request',
      {
        ...{ remote: 'origin', merge: 'refs/pull/5/head' },
        fetch: '+refs/pull/*/head:refs/remotes/origin/pr/*',
      },
      'refs/remotes/origin/pr/5',
    ],
    [
      'a folder of branches',
      {
        ...{ remote: 'origin', merge: 'refs/heads/team/topic' },
        fetch: '+refs/heads/team/*:refs/remotes/origin/*',
      },
      'refs/remotes/origin/topic',
    ],
    [
      'a folder that no remote is named after',
      {
        ...{ remote: 'origin', merge: 'refs/heads/topic' },
        fetch: '+refs/heads/*:refs/remotes/mirror/*',
      },
      'refs/remotes/mirror/topic',
    ],
  ] as const;

  it.each(PLACES)(
    'is there while the remote has it, and gone once it has not: %s',
    async (_, given, ref) => {
      const { commit, ...followed } = follow(server, given);
      expect(followed.ref).toBe(ref);
      const { run } = actionsFixture(mine);
      const there = { ...DONE, done: { stillThere: ref } };
      expect(await run('fetch', {})).toEqual(there);
      expect(await run('fetch', { remote: 'origin' })).toEqual(there);
      // It is asked for when a setting leaves its remote out.
      mine.run(['config', 'remote.origin.skipFetchAll', 'true']);
      expect(await run('fetch', {})).toEqual(there);
      server.run(['update-ref', '-d', given.merge]);
      expect(await run('fetch', {})).toEqual({
        ...{ ...DONE, done: { gone: { ref, commit } } },
      });
    },
  );

  it.each(PLACES.slice(0, 2))(
    'is pulled while the remote has it, and told as gone once it has not: %s',
    async (_, given, ref) => {
      const { commit } = follow(server, given);
      const { run } = actionsFixture(mine);
      const before = mine.head();
      expect(await run('pull', {})).toEqual({
        ...{ ...DONE, done: { before, after: commit } },
      });
      server.run(['update-ref', '-d', given.merge]);
      const at = { before: commit, after: commit };
      expect(await run('pull', {})).toEqual({
        ...{ ...DONE, done: { ...at, gone: { ref, commit } } },
      });
    },
  );

  it('is asked of its own remote when the name of another one begins alike', async () => {
    const other = serve('other.git');
    mine.run(['config', 'remote.a/b.url', other.root]);
    mine.run([
      'config',
      'remote.a/b.fetch',
      '+refs/heads/*:refs/remotes/a/b/*',
    ]);
    const { ref, commit } = follow(server, {
      ...{ remote: 'a', merge: 'refs/heads/b/topic' },
      fetch: '+refs/heads/*:refs/remotes/a/*',
    });
    expect(ref).toBe('refs/remotes/a/b/topic');
    const { run } = actionsFixture(mine);
    expect(await run('fetch', {})).toEqual({
      ...DONE,
      done: { stillThere: ref },
    });
    const before = mine.head();
    expect(await run('pull', {})).toEqual({
      ...{ ...DONE, done: { before, after: commit } },
    });
    expect(await run('fetch', { remote: 'a/b' })).toEqual(DONE);
    server.run(['update-ref', '-d', 'refs/heads/b/topic']);
    const gone = { ref, commit };
    expect(await run('fetch', {})).toEqual({ ...DONE, done: { gone } });
  });

  it('is told of by a push that brought it back', async () => {
    const { ref } = follow(server, {
      ...{ remote: 'origin', merge: 'refs/heads/own' },
      fetch: '+refs/heads/*:refs/remotes/origin/*',
    });
    server.run(['update-ref', '-d', 'refs/heads/own']);
    const { run } = actionsFixture(mine);
    expect(await run('push-branch', { branch: 'own' })).toMatchObject({
      ...{ kind: 'done', done: { stillThere: ref } },
    });
    mine.run(['checkout', '-q', '-b', 'alone']);
    const alone = await run('push-branch', {
      branch: 'alone',
      remote: 'origin',
    });
    expect(alone).toMatchObject({ kind: 'done' });
    expect(alone).not.toHaveProperty('done.stillThere');
    // One of the same name on another remote is not the one that was pushed.
    mine.run(['config', 'remote.other.url', serve('other.git').root]);
    mine.run([
      'config',
      'remote.other.fetch',
      '+refs/heads/*:refs/remotes/other/*',
    ]);
    mine.run(['config', 'branch.own.remote', 'other']);
    const elsewhere = { branch: 'own', remote: 'origin' };
    expect(await run('push-branch', elsewhere)).toMatchObject({
      ...{ kind: 'done', done: { stillThere: 'refs/remotes/origin/own' } },
    });
  });

  it('is asked for on the remote only when the fetch did not bring it, also of a pull request', async () => {
    const [, given] = PLACES[0];
    follow(server, given);
    const { actions, preview } = actionsFixture(mine);
    const running = actions.run(await preview('fetch', {}), {});
    const names: string[] = [];
    running.onStep(({ name }) => names.push(name));
    await running.answer;
    expect(names).toEqual(['remote']);
  });

  it('is nothing for a branch of a pull request that follows none, nor for one here', async () => {
    mine.run(['remote', 'add', 'origin', server.root]);
    mine.run(['checkout', '-q', '-b', 'pr/5']);
    const { run } = actionsFixture(mine);
    expect(await run('fetch', {})).toEqual(DONE);
    mine.run(['branch', '-q', '--set-upstream-to=main']);
    expect(await run('fetch', {})).toEqual(DONE);
  });
});
