// filid:contract AC-graph-actions-rename-branch
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { oddName } from '@plumbline/tools/src/__tests__/helpers/oddName';
import { repositoryState } from '@plumbline/tools/src/__tests__/helpers/repositoryState';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

describe('a branch that is renamed', () => {
  let repository: TestRepository;
  let one: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    one = repository.commit('One');
    repository.run(['branch', 'side']);
    repository.run(['remote', 'add', 'o', '/nowhere']);
    repository.run(['update-ref', 'refs/remotes/o/side', one]);
    repository.run(['branch', '-q', '-u', 'o/side', 'side']);
  });
  afterEach(() => repository.dispose());

  it.each([
    ['side', 'new'],
    ['side', 'side/deeper'],
    ['main', '한글'],
    ['-d', oddName(`a'b"c`)],
  ])(
    'from %s to %s stays where it is and follows what it followed',
    async (branch, name) => {
      repository.run(['update-ref', 'refs/heads/-d', one]);
      repository.write('a.txt', 'mine');
      const before = repositoryState(repository);
      const { run } = actionsFixture(repository);
      const answer = await run('rename-branch', { branch, name });
      expect(answer).toEqual({ kind: 'done', done: {} });
      const after = repositoryState(repository);
      const renamed = before.refs.map((ref) =>
        ref === `refs/heads/${branch} ${one}`
          ? `refs/heads/${name} ${one}`
          : ref,
      );
      expect(after.refs.toSorted()).toEqual(renamed.toSorted());
      expect([after.files, after.index]).toEqual([before.files, before.index]);
      const follows = [
        'for-each-ref',
        '--format=%(upstream)',
        `refs/heads/${name}`,
      ];
      expect(repository.text(follows)).toBe(
        branch === 'side' ? 'refs/remotes/o/side' : '',
      );
    },
  );

  it('tells what it follows, since that keeps its name', async () => {
    const { preview } = actionsFixture(repository);
    const given = await preview('rename-branch', { branch: 'side', name: 'x' });
    const upstream = { remote: 'o', name: 'side', commit: one };
    expect(given.facts).toMatchObject({ commit: one, upstream });
  });

  it.each([
    ['side', 'nothing-to-do'],
    ['main', 'name-taken'],
    ['main/x', 'name-taken'],
    ['-x', 'invalid-name'],
  ])('does not become %s', async (name, reason) => {
    const { refusal } = actionsFixture(repository);
    const input = { branch: 'side', name };
    expect(await refusal('rename-branch', input)).toBe(reason);
  });
});
