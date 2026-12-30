// filid:contract AC-pr-trace-shallow
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { historyFixture } from './helpers/historyFixture';
import { merged, tracerFixture } from './helpers/tracerFixture';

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
