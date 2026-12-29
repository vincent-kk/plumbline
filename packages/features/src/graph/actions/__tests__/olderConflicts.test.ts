// filid:contract AC-graph-actions-older-conflicts
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { oddName } from '@plumbline/tools/src/__tests__/helpers/oddName';
import {
  countingRunner,
  testRunner,
} from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { createFactReader } from '../lib/facts/createFactReader';
import type { OperationName, Operations } from '../types/operations';
import { actionsFixture } from './helpers/actionsFixture';

const FAR = 'refs/remotes/o/far';
/** An operation, and what it is asked for once the commits are known. */
interface Asked<N extends OperationName> {
  readonly name: N;
  readonly input: (at: {
    one: string;
    stash: string;
  }) => Operations[N]['input'];
  readonly choice?: Operations[N]['choice'];
}
type AnyAsked = Asked<OperationName>;
const asked = <N extends OperationName>(
  name: N,
  input: Asked<N>['input'],
  choice: Operations[N]['choice'] = {},
): Asked<N> => ({ name, input, choice });

describe('an operation that can leave no conflict', () => {
  let repository: TestRepository;
  let one: string;
  let stash: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    repository.write('gone.txt', 'gone');
    repository.write('moved.txt', 'moved');
    one = repository.commit('One');
    repository.write('a.txt', 'put away');
    repository.run(['stash', 'push', '-q']);
    stash = repository.text(['rev-parse', 'refs/stash']);
    repository.run(['branch', 'free']);
    repository.run(['tag', 'old']);
    repository.run(['remote', 'add', 'o', '/nowhere']);
    repository.run(['update-ref', FAR, one]);
    repository.run(['checkout', '-q', '-b', 'side']);
    repository.write('a.txt', 'side');
    repository.commit('Side');
    repository.run(['checkout', '-q', 'main']);
    repository.write('a.txt', '2');
    repository.commit('Two');
  });
  afterEach(() => repository.dispose());

  /** Runs an operation, and counts how often the state of the files was asked for. */
  const ran = async <N extends OperationName>({
    name,
    input,
    choice = {},
  }: Asked<N>) => {
    const counting = countingRunner(testRunner());
    const { run } = actionsFixture(repository, { runner: counting.runner });
    const answer = await run(name, input({ one, stash }), choice);
    const states = counting.calls.filter(([, name]) => name === 'status');
    return { answer, states: states.length };
  };

  const KEEPS_FILES: readonly AnyAsked[] = [
    asked('create-branch', () => ({ name: 'new', commit: one })),
    asked('rename-branch', () => ({ branch: 'free', name: 'other' })),
    asked('delete-branch', () => ({ branch: 'free' }), { force: true }),
    asked('create-tag', () => ({ name: 'new', commit: one })),
    asked('delete-tag', () => ({ tag: 'old' })),
    asked('drop-stash', () => ({ stash })),
    asked('forget-remote-branch', () => ({
      ...{ remoteBranch: FAR, commit: one },
    })),
  ];
  const SWITCHES: readonly AnyAsked[] = [
    asked('switch-branch', () => ({ branch: 'side' })),
    asked('check-out-commit', () => ({ commit: one })),
    asked('track-branch', () => ({ name: 'near', remoteBranch: FAR })),
    asked('create-branch', () => ({ name: 'new', commit: one }), {
      switchesToIt: true,
    }),
  ];
  const REMOTE: readonly AnyAsked[] = [
    asked('fetch', () => ({})),
    asked('push-branch', () => ({ branch: 'main', remote: 'o' })),
    asked('push-tag', () => ({ tag: 'old', remote: 'o' })),
    asked('delete-remote-tag', () => ({ tag: 'old', remote: 'o' })),
    asked('delete-remote-branch', () => ({ remoteBranch: FAR })),
  ];

  it.each([...KEEPS_FILES, ...REMOTE])(
    'is no stop at the merge that git was in before, when it fails: $name',
    async (given) => {
      repository.run(['merge', '-q', 'side'], { allowFail: true });
      const hooks = `${repository.root}/.git/hooks`;
      fs.mkdirSync(hooks, { recursive: true });
      const script = '#!/bin/sh\n[ "$1" = prepared ] && exit 1; exit 0\n';
      const hook = `${hooks}/reference-transaction`;
      fs.writeFileSync(hook, script, { mode: 0o755 });
      const { answer } = await ran(given);
      expect(answer).toEqual({
        ...{ kind: 'failed', text: expect.stringMatching(/./), finished: [] },
      });
    },
  );

  it.each(SWITCHES)(
    'is no stop at files that were in conflict before, when it fails: $name',
    async (given) => {
      repository.run(['stash', 'apply', '-q'], { allowFail: true });
      expect(repository.text(['ls-files', '-u'])).not.toBe('');
      const { answer } = await ran(given);
      expect(answer).toEqual({
        ...{ kind: 'failed', finished: [] },
        text: expect.stringContaining('resolve your current index first'),
      });
    },
  );

  it.each([...KEEPS_FILES, ...SWITCHES])(
    'does not wait for the state of the files: $name',
    async (given) => {
      const { answer, states } = await ran(given);
      expect([answer.kind, states]).toEqual(['done', 0]);
    },
  );

  describe('where git cannot tell the state of the files', () => {
    /** As where the program of a filter is not found from VS Code; what needs the changed file fails too. */
    const loseFilter = () => {
      repository.write('a.bin', '1');
      repository.commit('Three');
      repository.write('.git/info/attributes', '*.bin filter=far');
      repository.run(['config', 'filter.far.clean', '/nowhere/filter']);
      repository.run(['config', 'filter.far.required', 'true']);
      repository.write('a.bin', '2');
    };
    /** Only `git status` reads this setting. */
    const loseStatus = () =>
      repository.run(['config', 'status.submoduleSummary', 'bogus']);

    it.each<AnyAsked>([
      asked('switch-branch', () => ({ branch: 'side' })),
      asked('merge', () => ({ ref: 'refs/heads/side' })),
      asked('apply-stash', () => ({ stash })),
    ])('it is told why $name failed', async (given) => {
      loseFilter();
      const { answer, states } = await ran(given);
      expect(answer).toMatchObject({
        ...{ kind: 'failed', text: expect.stringContaining('clean filter') },
      });
      expect(states).toBe(0);
    });

    it('it is told that a merge ended well, and where one stopped', async () => {
      repository.run(['checkout', '-q', '-b', 'fits', one]);
      repository.write('new.txt', '1');
      repository.commit('Fits');
      repository.run(['checkout', '-q', 'main']);
      loseStatus();
      const fits = await ran(
        asked('merge', () => ({ ref: 'refs/heads/fits' })),
      );
      expect(fits.answer.kind).toBe('done');
      const { answer } = await ran(
        asked('merge', () => ({ ref: 'refs/heads/side' })),
      );
      expect(answer).toMatchObject({
        ...{ kind: 'stopped', at: 'merge', files: ['a.txt'] },
      });
    });
  });

  it('is not one that brings changes back, which counts the older conflicts first', async () => {
    // It leaves files in conflict, and git is in the middle of nothing.
    repository.run(['stash', 'apply', '-q'], { allowFail: true });
    const { answer, states } = await ran(
      asked('apply-stash', () => ({ stash })),
    );
    expect(answer).toEqual({
      ...{ kind: 'failed', text: expect.stringMatching(/./), finished: [] },
    });
    expect(states).toBe(0);
  });

  it('is told how many files are in conflict as `git status` counts them, whatever the conflict is', async () => {
    const facts = () => createFactReader(testRunner(), repository.worktree());
    const counts = async () => [
      await facts().conflicted(),
      (await facts().changes()).conflicted,
    ];
    expect(await counts()).toEqual([0, 0]);
    repository.run(['checkout', '-q', 'side']);
    repository.write('both.txt', 'side');
    const lineAndTab = oddName('a line\nand a\ttab');
    repository.write(lineAndTab, 'side');
    repository.run(['rm', '-q', 'gone.txt']);
    repository.run(['mv', 'moved.txt', 'here.txt']);
    repository.commit('More on the side');
    repository.run(['checkout', '-q', 'main']);
    repository.write('both.txt', 'main');
    repository.write(lineAndTab, 'main');
    repository.write('gone.txt', 'edited');
    repository.run(['mv', 'moved.txt', 'there.txt']);
    repository.commit('More here');
    repository.run(['merge', '-q', 'side'], { allowFail: true });
    // One was edited on both sides, two were added on both, one was deleted, and one has another name on each.
    expect(await counts()).toEqual([7, 7]);
    // Two names that are no UTF-8, and would be one if they were read as such.
    const entry = (byte: number) => [
      Buffer.from(`100644 ${repository.text(['rev-parse', 'HEAD:a.txt'])} 2\t`),
      Buffer.of(byte, 0),
    ];
    repository.run(['update-index', '-z', '--index-info'], {
      input: Buffer.concat([0xff, 0xfe].flatMap(entry)),
    });
    expect(await counts()).toEqual([9, 9]);
  });
});
