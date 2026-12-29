// filid:contract AC-pr-diff-reads
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#core/__tests__/helpers/countingRunner';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import { changedLines } from '../lib/changes/changedLines';
import { listCommits } from '../lib/changes/listCommits';
import { readChanges } from '../lib/changes/readChanges';

const numbers = (count: number, other: Readonly<Record<number, string>> = {}) =>
  Array.from({ length: count }, (_, at) => `${other[at] ?? at}\n`).join('');

describe('what a review reads of the repository', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());
  const runner = testRunner();

  it('are its commits, the oldest first, and none of the base', async () => {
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

  it('are its authors by the names that the repository maps them to', async () => {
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

  it('are the lines of a file that take a comment', async () => {
    repository.write('changed', numbers(40));
    repository.write('shorter', numbers(20));
    repository.write('gone', numbers(3));
    repository.write('bytes', Buffer.from([0, 1]));
    const base = repository.commit('Base');
    repository.write('changed', numbers(40, { 0: 'x', 20: 'y' }));
    repository.write('shorter', numbers(10));
    repository.run(['rm', '-q', 'gone']);
    repository.write('added', 'new\nlines\n');
    repository.write('bytes', Buffer.from([0, 2]));
    const head = repository.commit('Head');
    const wt = repository.worktree();
    const files = await readChanges(runner, wt, { base, head });
    const found: Record<string, unknown> = {};
    for (const file of files.ok ? files.value : []) {
      const lines = await changedLines(runner, wt, file);
      found[file.path] = lines.ok && lines.value;
    }
    expect(found).toEqual({
      added: [{ start: 0, end: Infinity }],
      changed: [
        { start: 0, end: 4 },
        { start: 17, end: 24 },
      ],
      shorter: [{ start: 7, end: 10 }],
      ...{ gone: [], bytes: [] },
    });
  });
});
