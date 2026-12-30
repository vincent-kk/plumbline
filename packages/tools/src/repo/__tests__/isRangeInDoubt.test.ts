// filid:contract AC-repo-range-in-doubt
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { listCommits } from '../lib/commit/listCommits';
import { isRangeInDoubt } from '../lib/shallow/isRangeInDoubt';
import { readCutCommits } from '../lib/shallow/readCutCommits';
import { branchMergedTwice } from './helpers/branchMergedTwice';

const SAME_SECOND = { GIT_COMMITTER_DATE: '1800000000 +0000' };

describe('a range in a shallow clone', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());
  const runner = testRunner();
  const isInDoubt = async (at: TestRepository, base: string, head: string) => {
    const told = await isRangeInDoubt(runner, at.worktree(), { base, head });
    expect(told.ok).toBe(true);
    return told.ok && told.value;
  };
  const commit = (at: TestRepository, title: string, date?: string) => {
    at.write('a.txt', `${title}\n`);
    const env = date === undefined ? {} : { GIT_COMMITTER_DATE: date };
    return at.commit(title, env);
  };
  /** Makes a clone of `main` that has so many commits of each line. */
  const clone = (depth: number) => {
    const target = repository.sibling('shallow');
    repository.run([
      ...['clone', '-q', `--depth=${depth}`, '--branch=main'],
      ...[`file://${repository.root}`, target],
    ]);
    return repository.adopt('shallow');
  };
  const begin = (title: string) => {
    const id = commit(repository, title);
    repository.run(['branch', '-M', 'main']);
    return id;
  };

  it('is in doubt where it meets the end', async () => {
    const old = begin('One');
    repository.run(['tag', 'old']);
    commit(repository, 'Two');
    const last = commit(repository, 'Three');
    const shallow = clone(1);
    shallow.run(['fetch', '-q', '--depth=1', 'origin', 'tag', 'old']);
    expect(await isInDoubt(shallow, old, last)).toBe(true);
  });

  it('is in doubt where only its beginning is cut off', async () => {
    const first = begin('One');
    commit(repository, 'Two');
    const last = commit(repository, 'Three');
    repository.run(['checkout', '-q', '-b', 'side', first]);
    const side = commit(repository, 'Side');
    const shallow = clone(9);
    shallow.run(['fetch', '-q', '--depth=1', 'origin', 'side']);
    expect(await isInDoubt(shallow, side, last)).toBe(true);
  });

  it('is in doubt where only its last commit is cut off', async () => {
    begin('One');
    repository.run(['tag', 'old']);
    commit(repository, 'Two');
    const last = commit(repository, 'Three');
    repository.run(['init', '-q', repository.sibling('other')]);
    const other = repository.adopt('other');
    const from = `file://${repository.root}`;
    other.run(['fetch', '-q', '--depth=1', from, 'main']);
    other.run(['fetch', '-q', from, 'tag', 'old']);
    const old = other.text(['rev-parse', 'old']);
    expect(await isInDoubt(other, old, last)).toBe(true);
  });

  it.each([
    ['', {}],
    [', also when all are of the same second', SAME_SECOND],
  ])(
    'is in doubt when it has a commit that its beginning has behind the end of both%s',
    async (_name, env) => {
      const { base, depth, end, head, old } = branchMergedTwice(
        repository,
        env,
      );
      expect(await isInDoubt(repository, base, head)).toBe(false);
      const shallow = clone(depth);
      const worktree = shallow.worktree();
      expect([...(await readCutCommits(worktree))]).toEqual([end]);
      const listed = await listCommits(runner, worktree, { base, head });
      const ids = listed.ok ? listed.value.map(({ id }) => id) : [];
      expect(ids).toEqual(expect.arrayContaining([...old]));
      expect(await isInDoubt(shallow, base, head)).toBe(true);
    },
  );

  it('is in doubt when such a commit is built on another end', async () => {
    const on = (branch: string, title: string) => {
      repository.run(['checkout', '-q', branch]);
      repository.write(`${branch}.txt`, `${title}\n`);
      return repository.commit(title, SAME_SECOND);
    };
    const merge = (branch: string) =>
      repository.run(['merge', '-q', '--no-ff', '--no-edit', branch], {
        env: SAME_SECOND,
      });
    begin('Root');
    const low = on('main', 'Low');
    repository.run(['branch', 'early']);
    const old = on('main', 'Old');
    repository.run(['branch', 'late']);
    const high = on('main', 'High');
    on('main', 'Above');
    on('early', 'Early');
    repository.run(['checkout', '-q', 'main']);
    merge('early');
    const base = repository.head();
    on('late', 'Late');
    repository.run(['checkout', '-q', 'main']);
    merge('late');
    const head = repository.head();
    const shallow = clone(4);
    const worktree = shallow.worktree();
    expect(await readCutCommits(worktree)).toEqual(new Set([low, high]));
    const listed = await listCommits(runner, worktree, { base, head });
    expect(listed.ok && listed.value.map(({ id }) => id)).toContain(old);
    expect(await isInDoubt(shallow, base, head)).toBe(true);
  });

  it('is in no doubt about what is built on the end, whatever the clock said', async () => {
    begin('One');
    const end = commit(repository, 'Two');
    const time = Number(repository.text(['log', '-1', '--format=%ct', end]));
    const shallow = clone(1);
    commit(shallow, 'In the same second', `${time} +0000`);
    commit(shallow, 'By a wrong clock', `${time - 9000} +0000`);
    const last = commit(shallow, 'After it', `${time - 8000} +0000`);
    expect(await isInDoubt(shallow, end, last)).toBe(false);
  });

  it('is in no doubt about a branch beside the end that is newer', async () => {
    begin('One');
    const end = commit(repository, 'Two');
    const shallow = clone(1);
    shallow.run(['checkout', '-q', '--orphan', 'other']);
    commit(shallow, 'Other');
    shallow.run(['checkout', '-q', 'main']);
    const merge = ['merge', '-q', '--allow-unrelated-histories', '-X', 'ours'];
    shallow.run([...merge, '-m', 'Both', 'other']);
    expect(await isInDoubt(shallow, end, shallow.head())).toBe(false);
  });
});
