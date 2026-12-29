// filid:contract AC-graph-actions-tags-stashes
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { oddName } from '@plumbline/tools/src/__tests__/helpers/oddName';
import { repositoryState } from '@plumbline/tools/src/__tests__/helpers/repositoryState';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

describe('a tag', () => {
  let repository: TestRepository;
  let one: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    one = repository.commit('One');
    repository.write('a.txt', '2');
    repository.commit('Two');
  });
  afterEach(() => repository.dispose());

  it.each(['v1', '한글', 'main', oddName(`a'b"c`)])(
    'named %s is made with a message or without, and gives itself back when deleted',
    async (name) => {
      const before = repositoryState(repository);
      const { run, refusal } = actionsFixture(repository);
      for (const words of [{}, { message: '-m "$(x)"' }]) {
        await run('create-tag', { name, commit: one, ...words });
        const object = repository.text(['rev-parse', `refs/tags/${name}`]);
        const kind = repository.text(['cat-file', '-t', object]);
        expect(kind).toBe('message' in words ? 'tag' : 'commit');
        const again = refusal('create-tag', { name, commit: one });
        expect(await again).toBe('name-taken');
        expect(await run('delete-tag', { tag: name })).toEqual({
          ...{ kind: 'done', done: { removed: object } },
        });
        expect(repositoryState(repository)).toEqual(before);
      }
      expect(await refusal('delete-tag', { tag: name })).toBe('not-found');
    },
  );
});

describe('a stash', () => {
  let repository: TestRepository;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    repository.write('b.txt', '1');
    repository.commit('One');
  });
  afterEach(() => repository.dispose());
  const change = () => {
    repository.write('a.txt', 'mine');
    repository.write('new.txt', 'mine too');
  };
  const newest = () => repository.text(['rev-parse', 'refs/stash']);

  it('takes the changes away and brings them back', async () => {
    change();
    const before = repositoryState(repository);
    const { run } = actionsFixture(repository);
    await run('push-stash', { message: 'My "work"' });
    expect(repositoryState(repository).files).toEqual({
      ...{ 'a.txt': '1', 'b.txt': '1', 'new.txt': 'mine too' },
    });
    expect(repository.text(['stash', 'list'])).toContain('My "work"');
    await run('apply-stash', { stash: newest() }, { dropsIt: false });
    expect(repositoryState(repository).files).toEqual(before.files);
    repository.run(['checkout', '-q', 'a.txt']);
    await run('apply-stash', { stash: newest() }, { dropsIt: true });
    expect(repositoryState(repository)).toEqual(before);
  });

  it('takes files git does not track only when wanted', async () => {
    repository.write('new.txt', 'mine');
    const { run } = actionsFixture(repository);
    expect(await run('push-stash', {})).toEqual({
      ...{ kind: 'refused', reason: 'nothing-to-do' },
    });
    await run('push-stash', {}, { includesUntracked: true });
    expect(Object.keys(repositoryState(repository).files)).toEqual([
      ...['a.txt', 'b.txt'],
    ]);
  });

  it('is not said to be made when git finds nothing that it can put away', async () => {
    const older = 'a.txt';
    repository.write(older, 'older');
    repository.run(['stash', 'push', '-q']);
    const stash = newest();
    repository.run(['init', '-q', 'sub']);
    repository.write('sub/x', '1');
    const inside = ['-C', 'sub', 'commit', '-q', '--allow-empty', '-m'];
    repository.run([...inside, 'One']);
    repository.run(['add', 'sub']);
    repository.run(['commit', '-q', '-m', 'With a submodule']);
    repository.run([...inside, 'Two']);
    const { preview, run } = actionsFixture(repository);
    const { facts } = await preview('push-stash', {});
    expect(facts.changes.changed).toBe(1);
    expect(await run('push-stash', {})).toEqual({
      ...{ kind: 'refused', reason: 'nothing-to-do' },
    });
    expect(newest()).toBe(stash);
    repository.write(older, 'newer');
    expect(await run('push-stash', {})).toEqual({ kind: 'done', done: {} });
    expect(newest()).not.toBe(stash);
  });

  it.each(['apply-stash', 'branch-from-stash'] as const)(
    'is dropped after %s, and not without it',
    async (name) => {
      change();
      repository.run(['stash', 'push', '-q']);
      const stash = newest();
      const { actions, preview } = actionsFixture(repository);
      const answer = async (branch: string) => {
        const running =
          name === 'apply-stash'
            ? actions.run(await preview(name, { stash }), { dropsIt: true })
            : actions.run(await preview(name, { stash, name: branch }), {});
        return running.answer;
      };
      // git applies nothing over a file that was changed.
      repository.write('a.txt', 'in the way');
      expect(await answer('one')).toMatchObject({
        ...{ kind: 'failed', finished: [] },
      });
      repository.run(['checkout', '-q', '-f', 'main']);
      repository.run(['stash', 'store', stash]);
      expect(await answer('two')).toEqual({
        ...{ kind: 'done', done: { removed: stash } },
      });
      expect(repositoryState(repository).files['a.txt']).toBe('mine');
    },
  );

  it('is known by its commit when others came and went', async () => {
    const { actions, run, preview, refusal } = actionsFixture(repository);
    change();
    await run('push-stash', { message: 'first' });
    const first = newest();
    const given = await preview('drop-stash', { stash: first });
    repository.write('b.txt', 'other');
    await run('push-stash', { message: 'second' });
    const second = newest();
    expect(await actions.run(given, {}).answer).toEqual({
      ...{ kind: 'refused', reason: 'changed' },
    });
    const { facts } = await preview('drop-stash', { stash: first });
    expect(facts).toMatchObject({ index: 1, message: 'On main: first' });
    expect(await run('drop-stash', { stash: first })).toEqual({
      ...{ kind: 'done', done: { removed: first } },
    });
    expect(newest()).toBe(second);
    const gone = refusal('drop-stash', { stash: first });
    expect(await gone).toBe('not-found');
  });

  it('is kept when it does not fit, and has nothing to abort', async () => {
    const { run } = actionsFixture(repository);
    change();
    await run('push-stash', {});
    repository.write('a.txt', 'other');
    repository.commit('Other');
    const answer = await run(
      ...(['apply-stash', { stash: newest() }, { dropsIt: true }] as const),
    );
    expect(answer).toMatchObject({
      ...{ kind: 'stopped', at: 'stash', files: ['a.txt'] },
      text: expect.stringContaining('CONFLICT (content)'),
    });
    expect(repository.text(['stash', 'list'])).not.toBe('');
  });

  it('becomes a branch where it was made', async () => {
    const start = repository.head();
    const { run } = actionsFixture(repository);
    change();
    await run('push-stash', {});
    repository.write('a.txt', 'other');
    repository.run(['commit', '-q', '-am', 'Other']);
    await run('branch-from-stash', { stash: newest(), name: 'work' });
    const { head, commit, files, stash } = repositoryState(repository);
    expect([head, commit, stash]).toEqual(['refs/heads/work', start, ['']]);
    expect(files).toMatchObject({ 'a.txt': 'mine' });
  });

  it('is not touched while git is in the middle of something it cannot end here', async () => {
    const { refusal } = actionsFixture(repository);
    repository.run(['bisect', 'start']);
    expect(await refusal('push-stash', {})).toBe('operation-in-progress');
    for (const name of ['abort', 'continue'] as const) {
      expect(await refusal(name, {})).toBe('unsupported-operation');
    }
  });

  it('drop the stash that was asked for although the commit of another is missing', async () => {
    const ids = ['a', 'b', 'c'].map((text) => {
      repository.write('a.txt', text);
      repository.run(['stash', 'push', '-q', '-m', text]);
      return repository.text(['rev-parse', 'refs/stash']);
    });
    const [oldest = '', lost = '', newest = ''] = ids;
    const file = `${lost.slice(0, 2)}/${lost.slice(2)}`;
    fs.rmSync(`${repository.root}/.git/objects/${file}`);
    const { run, preview } = actionsFixture(repository);
    const { facts } = await preview('drop-stash', { stash: oldest });
    expect(facts).toMatchObject({ index: 2, message: 'On main: a' });
    expect(await run('drop-stash', { stash: oldest })).toMatchObject({
      ...{ kind: 'done', done: { removed: oldest } },
    });
    const left = ['log', '-g', '--format=%H', 'refs/stash'];
    expect(repository.text(left)).toBe(newest);
  });
});
