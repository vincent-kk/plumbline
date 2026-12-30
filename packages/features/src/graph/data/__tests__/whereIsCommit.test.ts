// filid:contract AC-graph-data-where
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GitRunner } from '@plumbline/tools/git';
import {
  countingRunner,
  testRunner,
} from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { branchMergedTwice } from '@plumbline/tools/src/repo/__tests__/helpers/branchMergedTwice';
import { whereIsCommit } from '../lib/refs/whereIsCommit';

describe('where a commit is', () => {
  let repository: TestRepository;
  let first: string;
  let second: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    first = repository.commit('One');
    repository.write('a.txt', '2');
    second = repository.commit('Two');
  });
  afterEach(() => repository.dispose());
  const where = (commit: string, runner: GitRunner = testRunner()) =>
    whereIsCommit(runner, repository.worktree(), commit);

  it('is on a branch when anything leads to it: a branch here or of a remote, a tag, or `HEAD` alone', async () => {
    expect(await where(first)).toBe('on-branch');
    for (const ref of ['refs/remotes/o/main', 'refs/tags/v1', undefined]) {
      if (ref === undefined) {
        repository.run(['checkout', '-q', '--detach', second]);
      } else {
        repository.run(['update-ref', ref, second]);
      }
      repository.run(['update-ref', 'refs/heads/main', first]);
      expect(await where(second), ref ?? 'HEAD').toBe('on-branch');
      if (ref !== undefined) {
        repository.run(['update-ref', '-d', ref]);
        expect(await where(second), ref).toBe('apart');
      }
    }
  });

  it('is apart when only a stash or a reference of a tool leads to it', async () => {
    repository.run(['update-ref', 'refs/tools/x', second]);
    repository.run(['reset', '-q', '--hard', first]);
    expect(await where(second)).toBe('apart');
  });

  it('is on a branch also when it is dated later than all that came after it, as with a wrong clock', async () => {
    const late = { GIT_COMMITTER_DATE: '1900000000 +0000' };
    repository.run(['checkout', '-q', '--orphan', 'side']);
    const root = repository.commit('Late', late);
    for (let at = 0; at < 12; at++) {
      repository.write('a.txt', `${at}`);
      repository.commit(`After ${at}`);
    }
    repository.run(['checkout', '-q', 'main']);
    expect(await where(root)).toBe('on-branch');
    repository.run(['branch', '-q', '-D', 'side']);
    expect(await where(root)).toBe('apart');
    // It has a history in common with a branch by then, which alone does not count.
    const [tree, parent] = ['HEAD^{tree}', first];
    const args = ['commit-tree', '-m', 'Apart', '-p', parent, tree];
    expect(await where(repository.text(args, { env: late }))).toBe('apart');
  });

  it('is looked for once more, whatever the dates say, only when none seems to have it', async () => {
    const { calls, runner } = countingRunner();
    const names = () => calls.splice(0).map(([, name]) => name);
    await where(first, runner);
    expect(names()).not.toContain('merge-base');
    repository.run(['reset', '-q', '--hard', first]);
    // More references than one call can name.
    const ends = Array.from(
      { length: 401 },
      (_, at) =>
        `commit refs/heads/b${at}\ncommitter A <a@x> ${at} +0000\ndata 0\n`,
    );
    repository.run(['fast-import', '--quiet'], { input: ends.join('\n') });
    expect(await where(second, runner)).toBe('apart');
    expect(names().filter((name) => name === 'merge-base')).toHaveLength(2);
  });

  it('is missing when this clone does not hold it, as beyond the cut of a shallow one', async () => {
    const clone = repository.adopt('shallow');
    const from = `file://${repository.root}`;
    repository.run(['clone', '-q', '--depth', '1', from, clone.root]);
    const read = (commit: string) =>
      whereIsCommit(testRunner(), clone.worktree(), commit);
    expect([await read(second), await read(first)]).toEqual([
      ...['on-branch', 'missing'],
    ]);
  });

  it('can be on a branch that is cut off before it', async () => {
    const { base, depth, end, old } = branchMergedTwice(repository);
    const [, side = ''] = old;
    const clone = repository.adopt('shallow');
    const from = `file://${repository.root}`;
    const args = ['--depth', String(depth), '--branch', 'main'];
    repository.run(['clone', '-q', ...args, from, clone.root]);
    clone.run(['checkout', '-q', '--detach', base]);
    for (const ref of ['refs/heads/main', 'refs/remotes/origin/main']) {
      clone.run(['update-ref', ref, base]);
    }
    const read = (commit: string) =>
      whereIsCommit(testRunner(), clone.worktree(), commit);
    expect([await read(side), await read(end)]).toEqual([
      ...['cut-off', 'on-branch'],
    ]);
    clone.run(['fetch', '-q', '--unshallow', 'origin', 'main']);
    expect(await read(side)).toBe('on-branch');
  });

  it('is not known when git fails, and is asked for in background calls', async () => {
    const { calls, runner } = countingRunner();
    await where(first, runner);
    expect(calls.map(([, name]) => name)).toContain('rev-list');
    const failing: GitRunner = {
      ...testRunner(),
      run: async () => ({ ok: false, error: { kind: 'killed', signal: 'X' } }),
    };
    expect(await where(first, failing)).toBeUndefined();
    const options: unknown[] = [];
    const real = testRunner();
    await where(first, {
      ...real,
      run: (wt, args, option) => {
        options.push(option?.background);
        return real.run(wt, args, option);
      },
    });
    expect(new Set(options)).toEqual(new Set([true]));
  });
});
