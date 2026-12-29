// filid:contract AC-pr-diff-reads
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { changedLines } from '../lib/changes/changedLines';
import { readChanges } from '../lib/changes/readChanges';

const numbers = (count: number, other: Readonly<Record<number, string>> = {}) =>
  Array.from({ length: count }, (_, at) => `${other[at] ?? at}\n`).join('');

describe('what a review reads of the repository', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());
  const runner = testRunner();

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
