// filid:contract AC-graph-actions-commits
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { repositoryState } from '@plumbline/tools/src/__tests__/helpers/repositoryState';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

describe('a commit', () => {
  let repository: TestRepository;
  let ids: string[];
  beforeEach(() => {
    repository = TestRepository.create();
    ids = ['1', '2', '3'].map((text) => {
      repository.write(`${text}.txt`, text);
      return repository.commit(text);
    });
    repository.write('new.txt', 'mine');
  });
  afterEach(() => repository.dispose());
  const at = (index: number) => ids[index] ?? '';
  const log = () => repository.text(['log', '--format=%s']).split('\n');
  const files = () => Object.keys(repositoryState(repository).files);

  it('is taken out of the branch, from the end or from the middle', async () => {
    repository.run(['remote', 'add', 'o', '/nowhere']);
    repository.run(['update-ref', 'refs/remotes/o/main', at(1)]);
    const { run, preview } = actionsFixture(repository);
    const input = { commit: at(1) };
    expect((await preview('drop-commit', input)).facts).toMatchObject({
      ...{ parent: at(0), pushed: [at(1)], later: 1 },
    });
    const answer = await run('drop-commit', input);
    const done = { before: at(2), after: repository.head() };
    expect(answer).toEqual({ kind: 'done', done });
    expect([log(), files()]).toEqual([
      ...[
        ['3', '1'],
        ['1.txt', '3.txt', 'new.txt'],
      ],
    ]);
    await run('drop-commit', { commit: repository.head() });
    expect(repository.head()).toBe(at(0));
  });

  it('that is taken out keeps a branch of its own, while the later ones move along', async () => {
    repository.run(['config', 'rebase.updateRefs', 'true']);
    repository.write('4.txt', '4');
    fs.rmSync(`${repository.root}/new.txt`);
    repository.commit('4');
    repository.run(['branch', 'own', at(1)]);
    repository.run(['branch', 'later', at(2)]);
    const { run } = actionsFixture(repository);
    const input = { commit: at(1) };
    const later = 'refs/heads/later';
    const answer = await run('drop-commit', input);
    const after = repository.text(['rev-parse', 'main~1']);
    expect(answer).toMatchObject({
      done: { others: [{ ref: later, before: at(2), after }] },
    });
    expect(repository.text(['rev-parse', 'own'])).toBe(at(1));
  });

  it('stays when it cannot be taken out along single commits', async () => {
    const { refusal } = actionsFixture(repository);
    const of = (commit: string) => refusal('drop-commit', { commit });
    expect(await of(at(0))).toBe('root-commit');
    repository.run(['checkout', '-q', '-b', 'side', at(0)]);
    repository.run(['rm', '-q', '--cached', 'new.txt'], { allowFail: true });
    const beside = repository.commit('Beside');
    repository.run(['checkout', '-q', 'main']);
    expect(await of(beside)).toBe('not-on-branch');
    repository.run(['merge', '-q', '--no-edit', 'side']);
    expect(await of(repository.head())).toBe('merge-commit');
    expect(await of(at(2))).toBe('merge-in-range');
    // The second parent is not of this branch's own line.
    expect(await of(beside)).toBe('not-on-branch');
    repository.run(['checkout', '-q', '--detach']);
    expect(await of(at(2))).toBe('detached-head');
  });

  it('is picked and taken back, with the new end', async () => {
    repository.run(['checkout', '-q', '-b', 'side', at(0)]);
    const { run } = actionsFixture(repository);
    const picked = await run('cherry-pick', { commit: at(2) });
    const after = repository.head();
    expect(picked).toEqual({ kind: 'done', done: { before: at(0), after } });
    expect([log(), files()]).toEqual([
      ...[
        ['3', '1'],
        ['1.txt', '3.txt', 'new.txt'],
      ],
    ]);
    const reverted = await run('revert', { commit: after });
    expect(reverted).toMatchObject({ done: { before: after } });
    expect(files()).toEqual(['1.txt', 'new.txt']);
    expect(log()[0]).toBe('Revert "3"');
  });

  it.each(['cherry-pick', 'revert'] as const)(
    'stops %s at a conflict, goes on when it is solved, and fails for a merge',
    async (name) => {
      repository.write('3.txt', 'changed');
      repository.run(['add', '3.txt']);
      repository.run(['commit', '-q', '-m', 'Changed']);
      const beside = side();
      const commit = name === 'revert' ? at(2) : beside;
      const { run, refusal } = actionsFixture(repository);
      const answer = await run(name, { commit });
      const file = '3.txt';
      expect(answer).toMatchObject({
        kind: 'stopped',
        at: name,
        files: [file],
      });
      repository.write(file, 'solved');
      repository.run(['add', file]);
      expect((await run('continue', {})).kind).toBe('done');
      expect(repository.text(['status', '--porcelain'])).toBe('?? new.txt');
      expect(await refusal('continue', {})).toBe('no-operation');
      repository.run(['merge', '-q', '-s', 'ours', '--no-edit', 'side']);
      expect(await run(name, { commit: repository.head() })).toMatchObject({
        ...{ kind: 'failed', text: expect.stringContaining('is a merge') },
      });
    },
  );
  /** A commit beside the branch that changes the same file. */
  const side = () => {
    const main = repository.head();
    repository.run(['checkout', '-q', '-b', 'side', at(0)]);
    repository.write('3.txt', 'beside');
    repository.run(['add', '3.txt']);
    repository.run(['commit', '-q', '-m', 'Beside']);
    const commit = repository.head();
    repository.run(['checkout', '-q', 'main']);
    expect(repository.head()).toBe(main);
    return commit;
  };

  it('is where the branch goes by a reset, which says how much is not committed', async () => {
    repository.write('1.txt', 'edited');
    const { run, preview } = actionsFixture(repository);
    for (const mode of ['soft', 'mixed'] as const) {
      const before = repositoryState(repository);
      const answer = await run('reset', { commit: at(1), mode });
      const done = { before: at(2), after: at(1) };
      expect(answer).toEqual({ kind: 'done', done });
      expect(repositoryState(repository).files).toEqual(before.files);
      const isStaged = repository.text(['diff', '--cached', '--name-only']);
      expect(isStaged).toBe(mode === 'soft' ? '3.txt' : '');
      repository.run(['reset', '-q', at(2)]);
    }
    // git writes over a file it does not track when the commit has one of the name.
    repository.run(['rm', '-q', '--cached', '2.txt']);
    repository.run(['commit', '-q', '-m', 'Forget 2']);
    repository.write('2.txt', 'precious');
    const input = { commit: at(2), mode: 'hard' } as const;
    expect((await preview('reset', input)).facts.changes).toEqual({
      ...{ changed: 1, untracked: 2, conflicted: 0 },
    });
    await run('reset', input);
    expect(repositoryState(repository).files).toEqual({
      ...{ '1.txt': '1', '2.txt': '2', '3.txt': '3', 'new.txt': 'mine' },
    });
  });

  it('is no place for a branch when HEAD is on none', async () => {
    repository.run(['checkout', '-q', '--detach']);
    const { refusal } = actionsFixture(repository);
    const input = { commit: at(0), mode: 'soft' } as const;
    expect(await refusal('reset', input)).toBe('detached-head');
  });

  it('that is the present one is not said to be reset to when git did nothing', async () => {
    repository.write('1.txt', 'edited');
    const { run } = actionsFixture(repository);
    fs.writeFileSync(`${repository.root}/.git/index.lock`, '');
    const answer = await run('reset', { commit: at(2), mode: 'hard' });
    expect(answer).toMatchObject({
      ...{ kind: 'failed', text: expect.stringContaining('index.lock') },
    });
    expect(answer).not.toHaveProperty('done');
  });
});
