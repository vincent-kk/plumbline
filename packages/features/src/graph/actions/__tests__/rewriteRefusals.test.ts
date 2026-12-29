// filid:contract AC-graph-actions-rewrite-refusals
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { needs } from '@plumbline/tools/src/__tests__/helpers/needs';
import { repositoryState } from '@plumbline/tools/src/__tests__/helpers/repositoryState';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';
import { planOf } from './helpers/planOf';

describe('commits that are not rewritten', () => {
  let repository: TestRepository;
  let ids: string[];
  beforeEach(() => {
    repository = TestRepository.create();
    ids = ['0', '1', '2', '3'].map((text) => {
      repository.write('a.txt', `${text}\n`);
      repository.write(`${text}.txt`, text);
      return repository.commit(text);
    });
  });
  afterEach(() => repository.dispose());
  const at = (index: number) => ids[index] ?? '';

  it('are those of a plan that leaves one out, repeats one or names another', async () => {
    const { refusal } = actionsFixture(repository);
    const of = (...groups: string[][]) =>
      refusal('rewrite', { plan: planOf(...groups) });
    const wrong = 'plan-not-whole';
    expect(await of([at(1)], [at(3)])).toBe(wrong);
    expect(await of([at(2)], [at(2)])).toBe(wrong);
    expect(await of([at(3)], ['f'.repeat(40)])).toBe(wrong);
    expect(await of([at(3), at(2)])).toBe(wrong);
    expect(await of([at(2)], [], [at(3)])).toBe(wrong);
    expect(await of([...ids, 'f'.repeat(40)])).toBe(wrong);
    expect(await of([at(2)], [at(3)])).toBe('nothing-to-do');
  });

  it('conflict, which names the commit and the files and changes nothing', async () => {
    repository.write('0.txt', 'edited');
    const before = repositoryState(repository);
    const { run } = actionsFixture(repository);
    const plan = planOf([at(3)], [at(2)]);
    expect(await run('rewrite', { plan })).toEqual({
      ...{ kind: 'refused', reason: 'would-conflict' },
      ...{ commit: at(3), files: ['a.txt'] },
    });
    expect(repositoryState(repository)).toEqual(before);
  });

  needs('modesThatRefuse').it.each([
    // The first makes files anew, the second only a commit.
    ['files', (): string[][] => [[at(3)], [at(1)], [at(2)]]],
    ['a commit', (): string[][] => [[at(2), at(3)]]],
  ])(
    'fail with the words of git and change nothing when %s cannot be written',
    async (_, groups) => {
      const separate = ['x', 'y', 'z'].map((text) => {
        repository.write(`${text}.txt`, text);
        return repository.commit(text);
      });
      ids.splice(1, 3, ...separate);
      const before = repositoryState(repository);
      const { run } = actionsFixture(repository);
      const objects = `${repository.root}/.git/objects`;
      const folders = [
        objects,
        ...fs.readdirSync(objects).map((one) => `${objects}/${one}`),
      ];
      folders.forEach((folder) => fs.chmodSync(folder, 0o500));
      const answer = await run('rewrite', { plan: planOf(...groups()) });
      folders.forEach((folder) => fs.chmodSync(folder, 0o755));
      expect(answer).toMatchObject({
        ...{ kind: 'failed', finished: [] },
        text: expect.stringMatching(
          /insufficient permission|Permission denied/,
        ),
      });
      expect(repositoryState(repository)).toEqual(before);
    },
  );

  it('have a merge among them, or end where a shallow clone does', async () => {
    repository.run(['checkout', '-q', '-b', 'side', at(2)]);
    repository.write('side.txt', '1');
    repository.commit('Side');
    repository.run(['checkout', '-q', 'main']);
    repository.run(['merge', '-q', '--no-edit', 'side']);
    const merge = repository.head();
    const { refusal } = actionsFixture(repository);
    const plan = planOf([at(3), merge]);
    expect(await refusal('rewrite', { plan })).toBe('merge-in-range');
    repository.run(['reset', '-q', '--hard', at(3)]);
    const from = `file://${repository.root}`;
    const place = repository.sibling('cut');
    repository.run(['clone', '-q', '--depth=2', '-b', 'main', from, place]);
    const cut = actionsFixture(repository.adopt('cut'));
    const both = { plan: planOf([at(3)], [at(2)]) };
    expect(await cut.refusal('rewrite', both)).toBe('history-cut');
  });

  it('are on no branch, or git is in the middle of something', async () => {
    const { refusal } = actionsFixture(repository);
    const input = { plan: planOf([at(3)], [at(2)]) };
    repository.run(['checkout', '-q', '--detach']);
    expect(await refusal('rewrite', input)).toBe('detached-head');
    repository.run(['checkout', '-q', 'main']);
    repository.run(['revert', '--no-commit', 'HEAD~1'], { allowFail: true });
    expect(await refusal('rewrite', input)).toBe('operation-in-progress');
  });

  it('would leave other files than before', async () => {
    // Taking a change back before it was made drops one of the two.
    const make = (text: string, subject: string) => {
      repository.write('b.txt', text);
      return repository.commit(subject);
    };
    const start = make('1\n', 'Start');
    const change = make('2\n', 'Change');
    const back = make('1\n', 'Back');
    const { run } = actionsFixture(repository);
    const before = repositoryState(repository);
    const plan = planOf([start], [back], [change]);
    expect(await run('rewrite', { plan })).toMatchObject({
      reason: 'files-differ',
    });
    expect(repositoryState(repository)).toEqual(before);
  });
});
