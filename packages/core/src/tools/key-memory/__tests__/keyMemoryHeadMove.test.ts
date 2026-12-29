// filid:contract AC-key-memory-head-move
import { afterEach, describe, expect, it } from 'vitest';
import { countingRunner } from '#core/__tests__/helpers/countingRunner';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import type { RepoWorktree } from '#core/tools/repo';
import { createKeyMemory } from '../lib/memory/createKeyMemory';

const FILES = ['a.txt', 'b.txt', 'c.txt', 'd.txt'];
const bytes = (text: string) => Uint8Array.from(Buffer.from(text));

/**
 * main: c1 (a, b, c, d) → c2 (a) → c3 (d) → merge of topic → c4 (a);
 * topic from c2: t1 (b) → t2 (c).
 */
const history = () => {
  const repo = TestRepository.create();
  for (const file of FILES) {
    repo.write(file, `${file} 1\n`);
  }
  const c1 = repo.commit('c1');
  repo.write('a.txt', 'a 2\n');
  const c2 = repo.commit('c2');
  repo.run(['checkout', '-q', '-b', 'topic']);
  repo.write('b.txt', 'b 2\n');
  const t1 = repo.commit('t1');
  repo.write('c.txt', 'c 2\n');
  const t2 = repo.commit('t2');
  repo.run(['checkout', '-q', 'main']);
  repo.write('d.txt', 'd 2\n');
  const c3 = repo.commit('c3');
  repo.tick();
  repo.run(['merge', '-q', '--no-ff', '-m', 'merge topic', 'topic']);
  const merge = repo.head();
  repo.write('a.txt', 'a 3\n');
  const c4 = repo.commit('c4');
  return { repo, wt: repo.worktree(), c1, c2, t1, t2, c3, merge, c4 };
};

/**
 * Two merges on main change F and change it back to a side's identical content, so
 * `diff A B` and a combined-merge log miss F while its last changing commit moves.
 * A is on the first-parent chain of B.
 */
const mergeTrap = () => {
  const repo = TestRepository.create();
  const base = '1\n2\n3\n4\n5\n';
  const edited = '1\n2\n3\n4\nsame edit 5\n';
  repo.write('F', base);
  const b0 = repo.commit('base');
  repo.run(['checkout', '-q', '-b', 'b1']);
  repo.write('F', edited);
  repo.commit('b1 edit 5');
  repo.run(['checkout', '-q', '-b', 'b2', b0]);
  repo.write('F', edited);
  const b2 = repo.commit('b2 same edit 5');
  const mergeInto = (branch: string, message: string) => {
    repo.run(['checkout', '-q', 'b1']);
    repo.tick();
    repo.run(['merge', '--no-ff', '-q', '-m', message, branch]);
  };
  mergeInto('b2', 'A merge b2 into b1');
  const a = repo.head();
  repo.run(['checkout', '-q', '-b', 'y', b0]);
  repo.write('o.txt', 'y\n');
  const y = repo.commit('y unrelated');
  mergeInto('y', 'M1 merge y keeping y F');
  repo.run(['checkout', y, '--', 'F']);
  repo.tick();
  repo.run(['commit', '-q', '--amend', '--no-edit']);
  repo.run(['checkout', '-q', '-b', 'z', b2]);
  repo.write('o2.txt', 'z\n');
  const z = repo.commit('z unrelated');
  mergeInto('z', 'M2 merge z taking z F');
  repo.run(['checkout', z, '--', 'F']);
  repo.tick();
  repo.run(['commit', '-q', '--amend', '--no-edit']);
  return { repo, wt: repo.worktree(), a, b: repo.head() };
};

describe('createKeyMemory on HEAD moves', () => {
  let repository: TestRepository | undefined;
  afterEach(() => repository?.dispose());

  const keyAll = async (
    memory: ReturnType<typeof createKeyMemory>,
    wt: RepoWorktree,
    head: string,
  ) => {
    const commits: Record<string, string> = {};
    for (const file of FILES) {
      const key = await memory.keyFor(wt, bytes(file), head, '-w -M');
      commits[file] = key.ok ? key.value.commit : key.error.kind;
    }
    return commits;
  };
  const lastChanges = (head: string) =>
    Object.fromEntries(
      FILES.map((file) => [
        file,
        repository!.text(['rev-list', '-1', head, '--', file]),
      ]),
    );
  const lastChangeCalls = (calls: string[][]) =>
    calls.filter((call) => call[1] === 'rev-list' && call[2] === '-1').length;

  it('forgets only the paths a first-parent commit changed', async () => {
    const h = history();
    repository = h.repo;
    const { runner, calls } = countingRunner();
    const memory = createKeyMemory(runner);
    await keyAll(memory, h.wt, h.merge);
    expect(await keyAll(memory, h.wt, h.c4)).toEqual(lastChanges(h.c4));
    expect(lastChangeCalls(calls)).toBe(FILES.length + 1);
  });

  it('keeps every answer right along main under hostile log.diffMerges and diff.relative', async () => {
    const h = history();
    repository = h.repo;
    h.repo.run(['config', 'log.diffMerges', 'combined']);
    h.repo.run(['config', 'diff.relative', 'true']);
    const { runner, calls } = countingRunner();
    const memory = createKeyMemory(runner);
    for (const head of [h.c1, h.c2, h.c3, h.merge, h.c4]) {
      expect(await keyAll(memory, h.wt, head), head).toEqual(lastChanges(head));
    }
    expect(lastChangeCalls(calls)).toBeLessThan(5 * FILES.length);
  });

  it('forgets a path that merges changed and changed back, under log.diffMerges=combined', async () => {
    const trap = mergeTrap();
    repository = trap.repo;
    trap.repo.run(['config', 'log.diffMerges', 'combined']);
    const memory = createKeyMemory(countingRunner().runner);
    const at = async (head: string) => {
      const key = await memory.keyFor(trap.wt, bytes('F'), head, '-w -M');
      return key.ok ? key.value.commit : key.error.kind;
    };
    const before = await at(trap.a);
    const after = await at(trap.b);
    expect(after).not.toBe(before);
    expect(after).toBe(trap.repo.text(['rev-list', '-1', trap.b, '--', 'F']));
  });

  it('forgets everything on a move whose start is off the first-parent chain', async () => {
    const h = history();
    repository = h.repo;
    const { runner, calls } = countingRunner();
    const memory = createKeyMemory(runner);
    await keyAll(memory, h.wt, h.t1);
    expect(await keyAll(memory, h.wt, h.merge)).toEqual(lastChanges(h.merge));
    expect(lastChangeCalls(calls)).toBe(2 * FILES.length);
  });

  it('runs one transition for requests that see the same move', async () => {
    const h = history();
    repository = h.repo;
    const { runner, calls } = countingRunner();
    const memory = createKeyMemory(runner);
    await keyAll(memory, h.wt, h.merge);
    await Promise.all(
      FILES.map((file) => memory.keyFor(h.wt, bytes(file), h.c4, '-w -M')),
    );
    expect(calls.filter((call) => call[2] === '--first-parent')).toHaveLength(
      1,
    );
  });

  it('forgets everything when it is reset', async () => {
    const h = history();
    repository = h.repo;
    const { runner, calls } = countingRunner();
    const memory = createKeyMemory(runner);
    await keyAll(memory, h.wt, h.c4);
    memory.reset(h.wt);
    await keyAll(memory, h.wt, h.c4);
    expect(lastChangeCalls(calls)).toBe(2 * FILES.length);
  });

  it('ends a mask when HEAD moves', async () => {
    const h = history();
    repository = h.repo;
    const memory = createKeyMemory(countingRunner().runner);
    await memory.keyFor(h.wt, bytes('b.txt'), h.merge, '-w -M');
    memory.mask(h.wt, bytes('b.txt'), h.merge, memory.maskEra(h.wt));
    expect(memory.isMasked(h.wt, bytes('b.txt'), h.merge)).toBe(true);
    expect(memory.isMasked(h.wt, bytes('c.txt'), h.merge)).toBe(false);
    await memory.keyFor(h.wt, bytes('b.txt'), h.c4, '-w -M');
    expect(memory.isMasked(h.wt, bytes('b.txt'), h.merge)).toBe(false);
  });
});
