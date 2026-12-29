// filid:contract AC-graph-actions-continuing
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { unfinishedAnswer } from '../lib/engine/unfinishedAnswer';
import { actionsFixture } from './helpers/actionsFixture';

describe('going on with what git is in the middle of', () => {
  let repository: TestRepository;
  /** Where the branch was before a rebase, which nothing leads to afterwards. */
  let tip: string;
  beforeEach(() => {
    repository = TestRepository.create();
    for (const name of ['base', 'one', 'two', 'three']) {
      repository.write(name, name);
      repository.commit(name);
    }
    tip = repository.head();
  });
  afterEach(() => repository.dispose());
  /** Begins a rebase of the last three commits whose list `sed` has edited. */
  const begin = (script: string) =>
    repository.run([
      ...['-c', `sequence.editor=sed -i.bak ${script}`],
      ...['rebase', '-i', 'HEAD~3'],
    ]);
  /** Makes two branches that differ in one file, and gives the commit of the other one. */
  const clash = () => {
    repository.run(['checkout', '-q', '-b', 'side', 'HEAD~2']);
    repository.write('two', 'side');
    const side = repository.commit('Side');
    repository.run(['checkout', '-q', 'main']);
    return side;
  };

  it('is stopped again where git stops again, and done at the end, with where the branch was', async () => {
    begin("'s/^pick/edit/'");
    const { run } = actionsFixture(repository);
    for (let left = 2; left > 0; left -= 1) {
      expect(await run('continue', {})).toMatchObject({
        ...{ kind: 'stopped', at: 'rebase', files: [] },
      });
    }
    expect(await run('continue', {})).toEqual({
      ...{ kind: 'done', done: { before: tip, after: repository.head() } },
    });
  });

  it('commits what is staged once a conflict is solved', async () => {
    const commit = clash();
    const { run } = actionsFixture(repository);
    const stopped = { kind: 'stopped', files: ['two'] };
    expect(await run('cherry-pick', { commit })).toMatchObject(stopped);
    // It is git that says why it does not go on.
    expect(await run('continue', {})).toMatchObject({
      ...{ kind: 'failed', finished: [] },
      text: expect.stringMatching(/unmerged|conflict/),
    });
    repository.write('two', 'both');
    repository.run(['add', 'two']);
    expect(await run('continue', {})).toEqual({
      ...{ kind: 'done', done: { before: tip, after: repository.head() } },
    });
    expect(repository.text(['show', 'HEAD:two'])).toBe('both');
  });

  it('counts what is not staged when git does not go on with a rebase, whose words do not tell it', async () => {
    begin("'s/^pick/edit/'");
    const { run } = actionsFixture(repository);
    repository.write('new', 'not tracked');
    ['base', 'one'].forEach((name) => repository.write(name, 'later'));
    repository.run(['add', 'one']);
    expect(await run('continue', {})).toMatchObject({
      ...{ kind: 'failed', notStaged: 1 },
    });
    repository.run(['add', 'base']);
    expect(await run('continue', {})).toMatchObject({ kind: 'stopped' });
  });

  it('is left to a terminal where git has a list of several, which an abort ends', async () => {
    clash();
    repository.run(['checkout', '-q', 'side']);
    repository.write('one', 'side');
    repository.commit('Again');
    repository.run(['checkout', '-q', 'main']);
    repository.run(['cherry-pick', 'main..side'], { allowFail: true });
    const { preview, refusal, run } = actionsFixture(repository);
    expect((await preview('abort', {})).facts.changes).toMatchObject({
      ...{ operation: 'cherry-pick', isSeveral: true, conflicted: 1 },
    });
    expect(await refusal('continue', {})).toBe('unsupported-operation');
    expect(await run('abort', {})).toMatchObject({ kind: 'done' });
    expect(repository.head()).toBe(tip);
  });

  it('gives the words of git when an abort leaves HEAD where the user has moved it', async () => {
    clash();
    repository.run(['checkout', '-q', 'side']);
    repository.write('one', 'side');
    repository.commit('Again');
    repository.run(['checkout', '-q', 'main']);
    const pick = () =>
      repository.run(['cherry-pick', 'main..side'], { allowFail: true });
    const { run } = actionsFixture(repository);
    pick();
    expect(await run('abort', {})).toEqual({
      ...{ kind: 'done', done: { before: tip, after: tip } },
    });
    pick();
    repository.write('two', 'both');
    const own = repository.commit('Own');
    expect(await run('abort', {})).toEqual({
      kind: 'done',
      done: {
        ...{ before: own, after: own },
        said: expect.stringContaining('You seem to have moved HEAD'),
      },
    });
  });

  it.each(['reference-transaction', 'post-index-change'])(
    'says nothing of the hook %s when several were aborted and all went back',
    async (name) => {
      clash();
      repository.run(['checkout', '-q', 'side']);
      repository.write('one', 'side');
      repository.commit('Again');
      repository.run(['checkout', '-q', 'main']);
      repository.run(['cherry-pick', 'main..side'], { allowFail: true });
      const hooks = path.join(repository.root, '.git/hooks');
      fs.mkdirSync(hooks, { recursive: true });
      const text = '#!/bin/sh\necho "said by a hook"\n';
      fs.writeFileSync(path.join(hooks, name), text, { mode: 0o755 });
      const { run } = actionsFixture(repository);
      expect(await run('abort', {})).toEqual({
        ...{ kind: 'done', done: { before: tip, after: tip } },
      });
    },
  );

  it('says nothing more of an abort that brought changes back', async () => {
    const commit = clash();
    repository.run(['config', 'rebase.autoStash', 'true']);
    repository.write('three', 'mine');
    repository.run(['rebase', commit], { allowFail: true });
    const { run } = actionsFixture(repository);
    const { done, kind } = Object.assign({ done: {} }, await run('abort', {}));
    expect(kind).toBe('done');
    expect(done).not.toHaveProperty('said');
    expect(repository.head()).toBe(tip);
  });

  it('fails with the reason of git, also when that came on standard output alone', async () => {
    const failed = async (more: { text: string; said?: string }) => {
      return unfinishedAnswer(
        ...([testRunner(), repository.worktree()] as const),
        {
          call: { form: 'sequence', command: 'rebase', action: 'continue' },
          end: { kind: 'exited', exitCode: 1, stdout: Buffer.of(), ...more },
          finished: [],
        },
        { conflicted: 0 },
      );
    };
    expect(await failed({ text: '', said: 'the reason' })).toMatchObject({
      ...{ kind: 'failed', text: 'the reason' },
    });
    expect(await failed({ text: 'an error' })).toMatchObject({
      ...{ kind: 'failed', text: 'an error' },
    });
  });
});
