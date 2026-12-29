// filid:contract AC-graph-actions-meanwhile
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

describe('what changes between a preview and its run', () => {
  let repository: TestRepository;
  let one: string;
  let two: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    repository.write('b.txt', '1');
    one = repository.commit('One');
    repository.write('a.txt', '2');
    two = repository.commit('Two');
    repository.run(['branch', 'side', one]);
  });
  afterEach(() => repository.dispose());
  const text = (name: string) =>
    fs.readFileSync(`${repository.root}/${name}`, 'utf8');
  const CHANGED = { kind: 'refused', reason: 'changed' };

  it('keeps a hard reset from running when more files have changes', async () => {
    repository.write('a.txt', 'edited');
    const { actions, preview } = actionsFixture(repository);
    const input = { commit: one, mode: 'hard' } as const;
    const given = await preview('reset', input);
    repository.write('b.txt', 'hours of work');
    expect(await actions.run(given, {}).answer).toEqual(CHANGED);
    expect([text('a.txt'), text('b.txt')]).toEqual(['edited', 'hours of work']);
  });

  it('keeps an abort from ending another operation than the one it told of', async () => {
    repository.run(['checkout', '-q', 'side']);
    repository.write('a.txt', 'side');
    const side = repository.commit('Side');
    repository.run(['merge', 'main'], { allowFail: true });
    const { actions, preview } = actionsFixture(repository);
    const given = await preview('abort', {});
    repository.run(['merge', '--abort']);
    repository.run(['cherry-pick', two], { allowFail: true });
    expect(await actions.run(given, {}).answer).toEqual(CHANGED);
    expect(repository.text(['rev-parse', 'CHERRY_PICK_HEAD'])).toBe(two);
    expect(repository.head()).toBe(side);
  });

  /** What another program does with the list at the very moment, and which stash goes then. */
  const put = () => {
    repository.write('a.txt', 'c');
    repository.run(['stash', 'push', '-q']);
    return repository.text(['rev-parse', 'refs/stash']);
  };
  const take = () => void repository.run(['stash', 'drop', '-q']);

  it.each([
    ['the older one, before one more comes', 0, put, 1],
    ['the newest one, before one more comes', 1, put, undefined],
    ['the newest one, which is taken out before', 1, take, 0],
  ] as const)(
    'is told of a stash that went instead of the one that was asked for: %s',
    async (_, asked, meanwhile, went) => {
      const ids = ['a', 'b'].map((name) => {
        repository.write('a.txt', name);
        repository.run(['stash', 'push', '-q']);
        return repository.text(['rev-parse', 'refs/stash']);
      });
      const { actions, preview } = actionsFixture(repository);
      const given = await preview('drop-stash', { stash: ids[asked]! });
      const running = actions.run(given, {});
      let came: string | void = undefined;
      running.onStep(() => (came = meanwhile()));
      const answer = await running.answer;
      const removed = went === undefined ? came : ids[went];
      expect(answer).toMatchObject({
        ...{ kind: 'done', done: { removed } },
      });
      expect(repository.text(['stash', 'list', '--format=%H'])).not.toContain(
        removed,
      );
    },
  );
});
