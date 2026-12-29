// filid:contract AC-graph-actions-told
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

describe('an answer', () => {
  let repository: TestRepository;
  let server: TestRepository;
  let one: string;
  let two: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1\n');
    repository.write('b.txt', '1\n');
    one = repository.commit('One');
    const address = repository.sibling('server.git');
    repository.run(['clone', '-q', '--bare', '.', address]);
    server = repository.adopt('server.git');
    repository.run(['remote', 'add', 'o', address]);
    repository.run(['fetch', '-q', 'o']);
    repository.run(['branch', '-q', '-u', 'o/main']);
    repository.write('a.txt', '2\n');
    two = repository.commit('Two');
  });
  afterEach(() => repository.dispose());
  const at = (ref: string) => repository.text(['rev-parse', ref]);
  const script = (path: string, body: string) => {
    fs.mkdirSync(path.replace(/\/[^/]*$/, ''), { recursive: true });
    fs.writeFileSync(path, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  };
  const hook = (name: string, body: string) =>
    script(`${repository.root}/.git/hooks/${name}`, body);
  /** Makes a commit on the server that nobody has here. */
  const theirs = (...files: string[]) => {
    repository.run(['checkout', '-q', '-b', 'temporary', one]);
    files.forEach((name) => repository.write(name, 'theirs\n'));
    const id = repository.commit('Theirs');
    repository.run(['push', '-q', server.root, `+${id}:refs/heads/main`]);
    repository.run(['checkout', '-q', 'main']);
    repository.run(['branch', '-q', '-D', 'temporary']);
    repository.run(['update-ref', 'refs/remotes/o/main', one]);
    return id;
  };

  it.each<[string, string, 'merge' | 'rebase']>([
    ['is on another branch', 'checkout -q side', 'merge'],
    ['is on another branch', 'checkout -q side', 'rebase'],
    ['has another commit', 'commit -q --allow-empty -m Now', 'merge'],
    ['is on no branch', 'checkout -q --detach', 'merge'],
  ])(
    'refuses to go on with a pull when HEAD %s after the fetch (%s, %s)',
    async (_, command, way) => {
      theirs('c.txt');
      repository.run(['branch', 'side', one]);
      const { actions, preview } = actionsFixture(repository);
      const given = await preview('pull', {});
      const upload = repository.sibling('upload');
      script(
        upload,
        `(cd '${repository.root}' && env -u GIT_DIR git ${command}) >&2; exec git-upload-pack "$@"`,
      );
      repository.run(['config', 'remote.o.uploadpack', upload]);
      const refs = () => ['main', 'side'].map(at);
      expect(await actions.run(given, { way }).answer).toEqual({
        ...{ kind: 'refused', reason: 'changed' },
      });
      // What the user did is all that happened.
      expect(refs()[1]).toBe(one);
      expect(repository.text(['log', '--format=%s', 'main'])).not.toContain(
        'Theirs',
      );
    },
  );

  it('tells of changes that were put away and do not fit any more', async () => {
    repository.run(['config', 'merge.autoStash', 'true']);
    repository.run(['config', 'rebase.autoStash', 'true']);
    repository.run(['checkout', '-q', '-b', 'side', one]);
    repository.write('b.txt', 'side\n');
    repository.commit('Side');
    repository.run(['checkout', '-q', 'main']);
    for (const name of ['merge', 'rebase'] as const) {
      repository.run(['reset', '-q', '--hard', two]);
      repository.run(['stash', 'clear']);
      repository.write('b.txt', 'edited\n');
      const { run } = actionsFixture(repository);
      const answer = await run(name, { ref: 'refs/heads/side' });
      expect(answer).toMatchObject({
        ...{ kind: 'stopped', at: 'stash', files: ['b.txt'] },
        stash: at('stash@{0}'),
      });
      expect(at('HEAD')).not.toBe(two);
      const kept = repository.text(['show', 'stash@{0}:b.txt']);
      expect(kept).toBe('edited');
    }
  });

  it('gives what each address of a remote had before it was written over', async () => {
    const second = repository.sibling('second.git');
    repository.run(['clone', '-q', '--bare', '.', second]);
    const theirsNow = theirs('c.txt');
    const add = ['config', '--add', 'remote.o.pushurl'];
    repository.run([...add, server.root]);
    repository.run([...add, second]);
    repository.run(['reset', '-q', '--hard', one]);
    repository.write('d.txt', '1');
    repository.commit('Mine');
    const { run } = actionsFixture(repository);
    const answer = await run(
      ...(['push-branch', { branch: 'main' }, { force: 'always' }] as const),
    );
    const { pushed } = (answer.kind === 'done' && answer.done) || {
      pushed: [],
    };
    expect(pushed.map(({ result }) => result)).toEqual(
      Array(2).fill('overwritten'),
    );
    const [first = '', other = ''] = pushed.map(({ before = '' }) => before);
    expect([theirsNow.startsWith(first), two.startsWith(other)]).toEqual([
      ...[true, true],
    ]);
    expect(first.length * other.length).toBeGreaterThan(0);
  });

  it('refuses a lease on a branch whose end is not known', async () => {
    repository.run(['checkout', '-q', '-b', 'fresh']);
    const { run } = actionsFixture(repository);
    const input = { branch: 'fresh' };
    expect(await run('push-branch', input, { force: 'lease' })).toEqual({
      ...{ kind: 'refused', reason: 'not-found' },
    });
    expect(server.text(['branch', '--list', 'fresh'])).toBe('');
  });

  it('comes although a listener fails, and calls no older conflict a new one', async () => {
    const { actions, preview, run } = actionsFixture(repository);
    const running = actions.run(
      ...([
        await preview('create-tag', { name: 'v', commit: one }),
        {},
      ] as const),
    );
    const heard: string[] = [];
    running.onStep(() => {
      throw new Error('broken view');
    });
    running.onStep(({ name }) => heard.push(name));
    expect([await running.answer, heard]).toEqual([
      ...[{ kind: 'done', done: {} }, ['local']],
    ]);
    // An index with a conflict from before, and a hook that lets nothing be made.
    repository.run(['checkout', '-q', '-b', 'side', one]);
    repository.write('a.txt', 'side\n');
    repository.commit('Side');
    repository.run(['merge', '-q', 'main'], { allowFail: true });
    hook('reference-transaction', '[ "$1" = prepared ] && exit 1; exit 0');
    const answer = await run('create-tag', { name: 'w', commit: one });
    expect(answer.kind).toBe('failed');
  });

  it('is not that a rebase was done which stopped after its first commit', async () => {
    repository.run(['checkout', '-q', '-b', 'side', one]);
    repository.write('a.txt', 'side\n');
    repository.commit('Side');
    repository.run(['checkout', '-q', '--detach', one]);
    repository.write('d.txt', '1');
    repository.commit('Fits');
    repository.write('a.txt', 'mine\n');
    repository.commit('Does not');
    const { run } = actionsFixture(repository);
    const answer = await run('rebase', { ref: 'refs/heads/side' });
    expect(answer).toMatchObject({ kind: 'stopped', at: 'rebase' });
  });

  it('is not about a stop that was meant for the step before', async () => {
    repository.write('a.txt', 'put away');
    repository.run(['stash', 'push', '-q']);
    const stash = at('refs/stash');
    const { actions, preview } = actionsFixture(repository);
    const given = await preview('apply-stash', { stash });
    const running = actions.run(given, { dropsIt: true });
    const heard: boolean[] = [];
    running.onStep(({ name }) => {
      if (name !== 'local') {
        heard.push(running.forceStop('local'));
      }
    });
    expect(await running.answer).toEqual({
      ...{ kind: 'done', done: { removed: stash } },
    });
    expect(heard).toEqual([false]);
  });
});
