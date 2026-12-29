// filid:contract AC-history-commit-id
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { resolveCommitId } from '../lib/resolveCommitId';

describe('a commit by its shortened id', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());

  const ask = (id: string, of = repository) =>
    resolveCommitId(testRunner(), of.worktree(), id);

  it('is the whole id of a commit that is here', async () => {
    repository.write('a.txt', '1\n');
    const commit = repository.commit('One');
    for (const id of [commit, commit.slice(0, 7), commit.slice(0, 12)]) {
      expect(await ask(id), id).toEqual({ ok: true, value: commit });
    }
  });

  it('is none for an id of nothing or of what is no commit', async () => {
    repository.write('a.txt', '1\n');
    repository.commit('One');
    const tree = repository.text(['rev-parse', 'HEAD^{tree}']);
    for (const id of ['deadbee', 'd'.repeat(40), tree, tree.slice(0, 9)]) {
      expect(await ask(id), id).toEqual({ ok: true, value: undefined });
    }
  });

  it('is none for a commit that a shallow clone left out', async () => {
    repository.write('a.txt', '1\n');
    const one = repository.commit('One');
    repository.write('a.txt', '2\n');
    const two = repository.commit('Two');
    const url = `file://${repository.root}`;
    repository.run([
      ...['clone', '-q', '--depth=1', url],
      repository.sibling('shallow'),
    ]);
    const clone = repository.adopt('shallow');
    expect(await ask(one.slice(0, 9), clone)).toEqual({
      ok: true,
      value: undefined,
    });
    expect(await ask(two.slice(0, 9), clone)).toEqual({ ok: true, value: two });
  });

  it('is asked for only with what can be an id', async () => {
    for (const forged of [
      'HEAD',
      '-n1',
      '--all',
      'abcdef',
      'ABCDEF1',
      'a'.repeat(65),
      'abcdef1~1',
    ]) {
      await expect(ask(forged), forged).rejects.toThrow(TypeError);
    }
  });
});
