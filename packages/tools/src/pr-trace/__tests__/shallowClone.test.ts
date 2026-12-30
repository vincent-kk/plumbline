// filid:contract AC-pr-trace-shallow
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { readEntry } from '../lib/entry/readEntry';
import { historyFixture, UPSTREAM } from './helpers/historyFixture';
import { merged, NOW, tracerFixture } from './helpers/tracerFixture';

describe('a commit in a shallow clone', () => {
  let history: ReturnType<typeof historyFixture>;
  let clone: TestRepository;
  let fixture: ReturnType<typeof tracerFixture>;
  beforeEach(() => {
    history = historyFixture();
    clone = history.repository.adopt('shallow');
  });
  afterEach(() => {
    fixture.tracer.dispose();
    history.dispose();
  });
  const address = () => `file://${history.repository.root}`;
  const cloneTo = (depth: number) => {
    const args = ['-q', `--depth=${depth}`, '--branch=main', address()];
    history.repository.run(['clone', ...args, clone.root]);
    // Nothing is fetched from there any more: what is shows as a repository on GitHub.
    clone.run(['config', 'remote.origin.url', 'https://github.com/o/r.git']);
  };
  /** Brings the rest, which moves no reference. */
  const deepen = async () => {
    clone.run(['fetch', '-q', '--unshallow', address(), 'main']);
    await fixture.tracer.refsChanged(clone.worktree());
    await fixture.quiet();
  };
  const show = async (...commits: string[]) => {
    fixture.tracer.watch('a', clone.worktree(), commits);
    await fixture.quiet();
  };
  const numberOf = (commit: string) =>
    fixture.tracer.get(clone.worktree(), commit)?.number;

  /**
   * Makes a commit that came to `main` before the end of the clone and is reached by a later merge too, since another branch was built
   * on it.
   * @param cameBy - The title of the merge that brought it; without one it was made on `main`.
   */
  const builtOnLater = (cameBy?: string) => {
    if (cameBy !== undefined) history.on('first', 'main');
    const old = history.commit('Old');
    if (cameBy !== undefined) {
      history.on('main');
      history.merge('first', cameBy);
    }
    history.on('later', old);
    history.on('main');
    history.commit('End');
    history.commit('After it');
    history.on('later');
    const work = history.commit('Work');
    history.on('main');
    history.merge('later', 'Merge pull request #7 from o/later');
    cloneTo(3);
    return { old, work };
  };

  it.each([
    ['none when it was made on the branch', undefined, undefined],
    ['its own', 'Merge pull request #3 from o/first', 3],
  ])(
    'gets no number from a merge that came later, and once the clone is whole %s',
    async (_name, cameBy, number) => {
      const { old, work } = builtOnLater(cameBy);
      fixture = tracerFixture();
      fixture.state.mayAsk = false;
      await show(old, work);
      expect([numberOf(old), numberOf(work)]).toEqual([undefined, 7]);
      await deepen();
      expect([numberOf(old), numberOf(work)]).toEqual([number, 7]);
      // Nothing wrong was kept for the next window.
      const { store } = fixture;
      fixture.tracer.dispose();
      fixture = tracerFixture({ store });
      fixture.state.mayAsk = false;
      await show(old, work);
      expect([numberOf(old), numberOf(work)]).toEqual([number, 7]);
    },
  );

  it('gets no number from the checked-out branch while the better one can have it before the end', async () => {
    const start = history.repository.head();
    history.on('topic', 'main');
    const old = history.commit('Topic');
    history.on('main');
    history.merge('topic', 'Merge pull request #3 from o/topic');
    history.on('release', start);
    history.merge('topic', 'Merge pull request #9 from o/topic');
    history.on('main');
    for (let at = 0; at < 6; at += 1) history.commit(`After ${at}`);
    const args = ['-q', '--depth=4', '--no-single-branch', '-b', 'release'];
    history.repository.run(['clone', ...args, address(), clone.root]);
    clone.run(['config', 'remote.origin.url', 'https://github.com/o/r.git']);
    fixture = tracerFixture();
    fixture.state.mayAsk = false;
    await show(old);
    expect(numberOf(old)).toBeUndefined();
    await deepen();
    expect(numberOf(old)).toBe(3);
  });

  it('keeps the number of a merge that nothing before it can hide, also when a newer end was merged later', async () => {
    history.on('long', 'main');
    history.on('main');
    history.commit('End');
    history.commit('Before the merge');
    history.on('topic', 'main');
    const work = history.commit('Work');
    history.on('main');
    history.merge('topic', 'Merge pull request #7 from o/topic');
    history.on('long');
    for (let at = 0; at < 5; at += 1) history.commit(`Long ${at}`);
    history.on('main');
    history.merge('long', 'Merge pull request #8 from o/long');
    cloneTo(4);
    fixture = tracerFixture();
    fixture.state.mayAsk = false;
    await show(work);
    expect(numberOf(work)).toBe(7);
  });

  it('knows its line again once the clone is whole', async () => {
    history.on('fix', 'main');
    history.commit('Fix');
    history.on('main');
    // By somebody else: only on the line of the branch such a merge counts by itself.
    const merge = history.merge(
      'fix',
      'Merge pull request #3 from someone/fix',
    );
    history.commit('After it');
    const last = history.commit('Last');
    cloneTo(2);
    fixture = tracerFixture();
    fixture.state.mayAsk = false;
    await show(last);
    await deepen();
    await show(merge);
    const trace = fixture.tracer.get(clone.worktree(), merge);
    expect(trace).toMatchObject({ number: 3 });
    expect(trace).not.toHaveProperty('note');
  });

  it.each([
    ['none', [], { grade: 'none', localNumber: 3 }],
    [
      'another one',
      [merged(12)],
      { grade: 'confirmed', number: 12, localNumber: 3 },
    ],
  ])(
    'leaves the search for its number open for whoever has the whole history, beside %s of GitHub',
    async (_name, pulls, told) => {
      const { old, work } = builtOnLater('Merge pull request #3 from o/first');
      fixture = tracerFixture({ say: () => ({ pulls }) });
      await show(old, work);
      const { store } = fixture;
      const stored = (commit: string) =>
        readEntry(
          ...([store, UPSTREAM, commit, NOW, ['local', 'search']] as const),
        );
      expect(await stored(old)).toEqual({ kind: 'search', isOpen: true });
      expect(await stored(work)).toMatchObject({ kind: 'local' });
      await deepen();
      const trace = fixture.tracer.get(clone.worktree(), old);
      expect(trace).toMatchObject(told);
    },
  );

  it('leaves its search open also when git answers before GitHub', async () => {
    const { old } = builtOnLater('Merge pull request #3 from o/first');
    fixture = tracerFixture();
    fixture.hold();
    await show(old);
    fixture.release();
    const asked = [fixture.store, UPSTREAM, old, NOW, ['search']] as const;
    await expect
      .poll(() => readEntry(...asked))
      .toEqual({ kind: 'search', isOpen: true });
  });

  it('is not said to have no pull request while a better remote can have it before the end', async () => {
    const fork = history.repository.head();
    history.commit('End');
    history.commit('After it');
    cloneTo(2);
    clone.run(['config', 'remote.upstream.url', 'https://github.com/up/r.git']);
    clone.run([
      ...['fetch', '-q', address()],
      `${fork}:refs/remotes/origin/old`,
    ]);
    clone.run(['update-ref', 'refs/remotes/upstream/main', 'origin/main']);
    clone.run(['update-ref', '-d', 'refs/remotes/origin/main']);
    fixture = tracerFixture();
    await show(fork);
    expect(fixture.asked).toEqual([`o ${fork}`]);
    const { tracer } = fixture;
    const kinds = ['none'] as const;
    const asked = [fixture.store, UPSTREAM, fork, NOW, kinds] as const;
    // A sure "none" would be kept for a day.
    expect(await readEntry(...asked)).toBeUndefined();
    expect(tracer.get(clone.worktree(), fork)).toBeDefined();
  });

  it('is asked about when a remote can have it before the end, and is not when it is surely new', async () => {
    const pushed = history.commit('Pushed');
    cloneTo(2);
    history.commit('Pushed by others');
    clone.run([
      ...['fetch', '-q', '--depth=1', address()],
      '+main:refs/remotes/origin/main',
    ]);
    clone.write('mine.txt', '1');
    const mine = clone.commit('Mine');
    fixture = tracerFixture({ say: () => ({ pulls: [merged(5)] }) });
    await show(pushed, mine);
    expect(numberOf(pushed)).toBe(5);
    expect(fixture.tracer.get(clone.worktree(), mine)).toMatchObject({
      circumstance: 'not-on-remote',
    });
    expect(fixture.asked).toEqual([`o ${pushed}`]);
  });
});
