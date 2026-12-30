// filid:contract AC-graph-actions-shallow
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { repositoryState } from '@plumbline/tools/src/__tests__/helpers/repositoryState';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import {
  branchMergedTwice,
  type TwiceMerged,
} from '@plumbline/tools/src/repo/__tests__/helpers/branchMergedTwice';
import { actionsFixture } from './helpers/actionsFixture';

describe('in a shallow clone', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());
  /** Makes a clone of `main` with so many commits of each line. */
  const cloned = (depth: number) => {
    const target = repository.sibling('shallow');
    repository.run([
      ...['clone', '-q', `--depth=${depth}`, '-b', 'main'],
      ...[`file://${repository.root}`, target],
    ]);
    return repository.adopt('shallow');
  };

  describe('of one line', () => {
    let ids: string[];
    let clone: TestRepository;
    beforeEach(() => {
      ids = ['0', '1', '2', '3'].map((text) => {
        repository.write(`${text}.txt`, text);
        return repository.commit(text);
      });
      clone = cloned(2);
    });
    const at = (index: number) => ids[index] ?? '';

    it.each(['revert', 'cherry-pick', 'drop-commit'] as const)(
      'the commit at the end is no first one to %s, which would take in every file',
      async (name) => {
        const { refusal, run } = actionsFixture(clone);
        const before = repositoryState(clone);
        expect(await refusal(name, { commit: at(2) })).toBe('history-cut');
        expect(repositoryState(clone)).toEqual(before);
        // The one after it has its parent here.
        const isPick = name === 'cherry-pick';
        if (isPick) clone.run(['reset', '-q', '--hard', at(2)]);
        expect((await run(name, { commit: at(3) })).kind).toBe('done');
        const files = Object.keys(repositoryState(clone).files);
        const kept = ['0.txt', '1.txt', '2.txt'];
        expect(files).toEqual(isPick ? [...kept, '3.txt'] : kept);
      },
    );

    it('commits are not made again while a remote can have them behind its end', async () => {
      repository.write('4.txt', '4');
      repository.commit('4');
      const { refusal, preview } = actionsFixture(clone);
      const input = { commit: at(3) };
      const { facts } = await preview('drop-commit', input);
      expect(facts.pushed).toEqual([at(3)]);
      clone.run(['fetch', '-q', '--depth=1', 'origin']);
      expect(await refusal('drop-commit', input)).toBe('history-cut');
      clone.run(['fetch', '-q', '--unshallow', 'origin']);
      const whole = await preview('drop-commit', input);
      expect(whole.facts.pushed).toEqual([at(3)]);
    });
  });

  it('a pull makes nothing again that the remote took and gave back, although git knows where the branch left it', async () => {
    repository.write('a.txt', '1');
    repository.commit('One');
    const clone = cloned(1);
    clone.write('mine.txt', '1');
    const mine = clone.commit('Mine');
    repository.run(['fetch', '-q', clone.root, 'main']);
    repository.run(['merge', '-q', '--ff-only', 'FETCH_HEAD']);
    repository.tick();
    repository.run(['revert', '--no-edit', 'HEAD']);
    repository.write('a.txt', '2');
    repository.commit('Two');
    clone.run(['fetch', '-q', '--depth=1', 'origin']);
    clone.run(['config', 'pull.rebase', 'true']);
    expect(await actionsFixture(clone).run('pull', {})).toMatchObject({
      ...{ kind: 'refused', reason: 'history-cut' },
    });
    expect(clone.head()).toBe(mine);
    clone.run(['fetch', '-q', '--unshallow', 'origin']);
    const { run } = actionsFixture(clone);
    expect(await run('pull', {})).toMatchObject({ kind: 'done' });
    expect(clone.head()).toBe(repository.head());
  });

  it('a pull puts nothing again on a remote that has it in sight, also when a newer end came with it', async () => {
    repository.write('a.txt', '1');
    repository.commit('One');
    const clone = cloned(1);
    clone.write('mine.txt', '1');
    clone.commit('Mine');
    repository.run(['checkout', '-q', '-b', 'long']);
    repository.run(['fetch', '-q', clone.root, 'main:main']);
    for (let at = 0; at < 5; at += 1) {
      repository.write('long.txt', `${at}`);
      repository.commit(`Long ${at}`);
    }
    // The clone has the end of the other branch, and learns of the merge by the pull alone.
    clone.run([
      ...['fetch', '-q', '--depth=1', 'origin'],
      'long:refs/remotes/origin/long',
    ]);
    repository.run(['checkout', '-q', 'main']);
    repository.tick();
    repository.run(['merge', '-q', '--no-ff', '--no-edit', 'long']);
    clone.run(['config', 'pull.rebase', 'true']);
    const { run } = actionsFixture(clone);
    expect(await run('pull', {})).toMatchObject({ kind: 'done' });
    expect(clone.head()).toBe(repository.head());
  });

  it('counts are told as doubtful when only one side can be wrong, whichever it is', async () => {
    const commit = (at: TestRepository, file: string, text: string) => {
      at.write(file, text);
      return at.commit(text);
    };
    commit(repository, 'a.txt', '1');
    repository.run(['branch', 'old']);
    commit(repository, 'a.txt', '2');
    const clone = cloned(1);
    repository.run(['checkout', '-q', 'old']);
    commit(repository, 'old.txt', 'old');
    repository.run(['checkout', '-q', 'main']);
    repository.tick();
    repository.run(['merge', '-q', '--no-ff', '--no-edit', 'old']);
    commit(clone, 'mine.txt', 'mine');
    clone.run(['fetch', '-q', 'origin']);
    clone.run(['branch', 'mine']);
    const told = async (ref: string) =>
      (await actionsFixture(clone).preview('merge', { ref })).facts;
    const doubtful = { isInDoubt: true };
    expect(await told('refs/remotes/origin/main')).toMatchObject(doubtful);
    clone.run(['reset', '-q', '--hard', 'origin/main']);
    expect(await told('refs/heads/mine')).toMatchObject(doubtful);
  });

  describe('with a branch that was merged before the end', () => {
    let made: TwiceMerged;
    let clone: TestRepository;
    beforeEach(() => {
      made = branchMergedTwice(repository);
      clone = cloned(made.depth);
      clone.run(['branch', 'side', `${made.head}^2`]);
      clone.run(['branch', 'merged', made.old[1] ?? '']);
      clone.run(['reset', '-q', '--hard', made.base]);
    });
    const SIDE = { ref: 'refs/heads/side' };

    it('counts of commits are told as doubtful, and those of a whole repository are not', async () => {
      const { preview } = actionsFixture(clone);
      const doubtful = { behind: 3, isInDoubt: true };
      expect((await preview('merge', SIDE)).facts).toMatchObject(doubtful);
      clone.run(['fetch', '-q', '--unshallow', 'origin']);
      const { facts } = await actionsFixture(clone).preview('merge', SIDE);
      expect(facts).toMatchObject({ behind: 1 });
      expect(facts).not.toHaveProperty('isInDoubt');
    });

    it('commits that the other branch can have already are not made again on it', async () => {
      clone.run(['checkout', '-q', 'side']);
      const { refusal, preview } = actionsFixture(clone);
      const onto = { ref: 'refs/heads/main' };
      expect(await refusal('rebase', onto)).toBe('history-cut');
      // What is built on the end is known to be new.
      clone.run(['checkout', '-q', '-b', 'own', `${made.base}~1`]);
      clone.write('own.txt', '1');
      clone.commit('Own');
      expect((await preview('rebase', onto)).facts).toMatchObject({ ahead: 1 });
    });

    it('a pull joins what git can join', async () => {
      clone.run(['branch', '-q', '--set-upstream-to=origin/main', 'main']);
      const { run } = actionsFixture(clone);
      expect(await run('pull', {})).toMatchObject({
        ...{ kind: 'done', done: { after: made.head } },
      });
    });

    it('a pull makes nothing again that the remote can have already', async () => {
      // The remote went on from the base, and never had what was built on the branch.
      repository.run(['reset', '-q', '--hard', made.base]);
      repository.write('main.txt', 'Newest\n');
      repository.commit('Newest');
      clone.run(['checkout', '-q', 'side']);
      clone.run(['branch', '-q', '--set-upstream-to=origin/main', 'side']);
      // Else git knows from the clone that the branch was there once.
      const log = `${clone.root}/.git/logs/refs/remotes/origin/main`;
      fs.rmSync(log, { force: true });
      const before = clone.head();
      const { run } = actionsFixture(clone);
      expect(await run('pull', {}, { way: 'rebase' })).toMatchObject({
        ...{ kind: 'refused', reason: 'history-cut' },
      });
      expect(clone.head()).toBe(before);
    });

    it('a branch is not said to be unmerged when the end can hide that', async () => {
      const { preview } = actionsFixture(clone);
      const of = async (branch: string) =>
        (await preview('delete-branch', { branch })).facts;
      expect(await of('merged')).toMatchObject({
        ...{ isMerged: false, mayBeMerged: true },
      });
      clone.run(['branch', 'new', made.base]);
      clone.run(['checkout', '-q', 'new']);
      clone.write('new.txt', '1');
      clone.commit('New');
      clone.run(['checkout', '-q', 'main']);
      const facts = await of('new');
      expect(facts.isMerged).toBe(false);
      expect(facts).not.toHaveProperty('mayBeMerged');
    });
  });
});
