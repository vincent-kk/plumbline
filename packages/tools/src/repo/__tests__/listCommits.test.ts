// filid:contract AC-repo-list-commits
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { listCommits } from '../lib/commit/listCommits';

describe('the commits between two', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());
  const runner = testRunner();

  it('are those of a branch, the oldest first, and none of the base', async () => {
    repository.write('a', '1');
    const base = repository.commit('Base');
    repository.write('a', '2');
    const one = repository.commit('한글 "one"\n\nMore words.');
    repository.run(['checkout', '-q', '-b', 'side', base]);
    repository.write('b', '1');
    const side = repository.commit('Side');
    repository.run(['checkout', '-q', '-']);
    repository.run(['merge', '-q', '--no-edit', 'side']);
    const head = repository.head();
    const wt = repository.worktree();
    const listed = await listCommits(runner, wt, { base, head });
    const commits = listed.ok ? listed.value : [];
    expect(new Set(commits.map(({ id }) => id))).toEqual(
      new Set([one, side, head]),
    );
    expect(commits.at(-1)?.id).toBe(head);
    expect(commits.find(({ id }) => id === one)).toEqual({
      ...{ id: one, title: '한글 "one"' },
      author: repository.text(['log', '-1', '--format=%an', one]),
      authorTime: Number(repository.text(['log', '-1', '--format=%at', one])),
    });
    expect(await listCommits(runner, wt, { base: head, head })).toEqual({
      ...{ ok: true, value: [] },
    });
  });

  it('have their authors by the names that the repository maps them to', async () => {
    repository.write('a', '1');
    const base = repository.commit('Base');
    repository.write('.mailmap', 'Ann Example <author@example.invalid>\n');
    const head = repository.commit('Name the author');
    const wt = repository.worktree();
    const listed = await listCommits(runner, wt, { base, head });
    expect(listed.ok && listed.value.map(({ author }) => author)).toEqual([
      'Ann Example',
    ]);
  });
});
