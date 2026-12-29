// filid:contract AC-graph-actions-create-branch
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { oddName } from '@plumbline/tools/src/__tests__/helpers/oddName';
import { repositoryState } from '@plumbline/tools/src/__tests__/helpers/repositoryState';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

describe('a new branch', () => {
  let repository: TestRepository;
  let one: string;
  let two: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    one = repository.commit('One');
    repository.run(['branch', 'side']);
    repository.write('a.txt', '2');
    two = repository.commit('Two');
  });
  afterEach(() => repository.dispose());

  it.each(['new', '한글', oddName(`a'b"c`), '$(x)', 'v'])(
    'is made as %s, and nothing else changes',
    async (name) => {
      repository.run(['tag', 'v', two]);
      repository.write('a.txt', 'mine');
      const before = repositoryState(repository);
      const { run } = actionsFixture(repository);
      const answer = await run('create-branch', { name, commit: one });
      expect(answer).toEqual({ kind: 'done', done: {} });
      const { refs, ...after } = repositoryState(repository);
      const made = `refs/heads/${name} ${one}`;
      expect(refs.toSorted()).toEqual([...before.refs, made].toSorted());
      expect(after).toEqual({ ...before, refs: undefined });
    },
  );

  it('is switched to when it is made, if wanted, with the changes that fit', async () => {
    repository.write('new.txt', 'mine');
    const { run } = actionsFixture(repository);
    const input = { name: 'new', commit: one };
    expect(await run('create-branch', input, { switchesToIt: true })).toEqual({
      ...{ kind: 'done', done: { isSwitched: true } },
    });
    const { head, commit, files } = repositoryState(repository);
    expect([head, commit]).toEqual(['refs/heads/new', one]);
    expect(files).toEqual({ 'a.txt': '1', 'new.txt': 'mine' });
  });

  it.each([
    ...(['-d', '--force', 'a b', 'HEAD', '', 'x..y'] as const).map(
      (name) => [name, 'invalid-name'] as const,
    ),
    ...(['side', 'side/x'] as const).map(
      (name) => [name, 'name-taken'] as const,
    ),
  ])('is not made as %j', async (name, reason) => {
    const { refusal } = actionsFixture(repository);
    const input = { name, commit: one };
    expect(await refusal('create-branch', input)).toBe(reason);
  });
});
