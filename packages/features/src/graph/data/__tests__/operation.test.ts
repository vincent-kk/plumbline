// filid:contract AC-graph-data-operation
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  countingRunner,
  testRunner,
} from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { readOperation } from '../lib/changes/readOperation';

describe.each(['files', 'reftable'] as const)(
  'what git is in the middle of, with references in %s',
  (format) => {
    let repository: TestRepository;
    beforeEach(() => {
      repository = TestRepository.create(
        format === 'reftable' ? { refFormat: format } : {},
      );
      const commit = (text: string) => {
        repository.write('a.txt', `${text}\n`);
        repository.commit(text);
      };
      commit('one');
      repository.run(['checkout', '-q', '-b', 'side']);
      commit('side');
      commit('side again');
      repository.run(['checkout', '-q', 'main']);
      commit('main');
      commit('more');
    });
    afterEach(() => repository.dispose());

    const read = async () => {
      const inner = testRunner();
      const { signal } = new AbortController();
      const { runner, calls } = countingRunner({
        ...inner,
        run: (wt, args, options) => {
          expect(options).toEqual({ background: true, signal });
          return inner.run(wt, args, options);
        },
      });
      const operation = await readOperation(
        ...([runner, repository.worktree(), signal] as const),
      );
      // Only a reftable repository may need git for it.
      expect(format === 'reftable' ? 0 : calls.length).toBe(0);
      return operation;
    };
    const start = (...command: string[]) =>
      repository.run(command, { allowFail: true });

    it.each([
      [['merge', 'side'], 'merge'],
      [['cherry-pick', 'side'], 'cherry-pick'],
      [['revert', '--no-edit', 'HEAD~1'], 'revert'],
      [['rebase', '--merge', 'side'], 'rebase'],
      [['rebase', '--apply', 'side'], 'rebase'],
      [['bisect', 'start'], 'bisect'],
      [['log', '-1'], undefined],
    ])('is told after %j', async (command, operation) => {
      start(...command);
      expect(await read()).toEqual(operation ? { operation } : {});
    });

    it.each([
      [['cherry-pick', 'main..side'], 'cherry-pick'],
      [['revert', '--no-edit', 'HEAD~1', 'HEAD~2'], 'revert'],
    ])('goes on after the first commit of %j', async (command, operation) => {
      start(...command);
      expect(await read()).toEqual({ operation, isSeveral: true });
      repository.write('a.txt', 'solved\n');
      repository.run(['add', 'a.txt']);
      repository.run(['commit', '-q', '-m', 'Solved']);
      expect(await read()).toEqual({ operation, isSeveral: true });
      start(command[0] ?? '', '--abort');
      expect(await read()).toEqual({});
    });
  },
);

describe('what several traces tell', () => {
  let repository: TestRepository;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    repository.commit('One');
  });
  afterEach(() => repository.dispose());

  it.each([
    [['rebase-merge/done', 'CHERRY_PICK_HEAD', 'MERGE_HEAD'], 'rebase'],
    [['rebase-apply/applying'], 'am'],
    [['BISECT_LOG', 'REVERT_HEAD'], 'revert'],
    [['BISECT_LOG', 'sequencer/todo'], 'cherry-pick'],
  ])('is the operation that holds the others: %j', async (files, operation) => {
    for (const name of files) {
      const file = path.join(repository.root, '.git', name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, 'pick a\n');
    }
    const { runner } = countingRunner();
    const found = await readOperation(runner, repository.worktree());
    expect(found.operation).toBe(operation);
  });
});
