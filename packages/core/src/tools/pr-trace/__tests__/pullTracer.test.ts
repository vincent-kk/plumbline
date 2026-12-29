// filid:contract AC-pr-trace-tracer
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#core/__tests__/helpers/countingRunner';
import type { GitRunner, Sha } from '#core/tools/git';
import { historyFixture } from './helpers/historyFixture';
import { merged, tracerFixture, withoutPulls } from './helpers/tracerFixture';

const github = (owner: string) => `https://github.com/${owner}/r.git`;

describe('the tracer', () => {
  let history: ReturnType<typeof historyFixture>;
  beforeEach(() => (history = historyFixture()));
  afterEach(() => history.dispose());

  /** Points a remote at an owner's repository and puts its main branch at HEAD. */
  const push = (owner = 'o', remote = 'origin') => {
    history.repository.run(['config', `remote.${remote}.url`, github(owner)]);
    history.repository.run([
      'update-ref',
      `refs/remotes/${remote}/main`,
      'HEAD',
    ]);
  };
  const settled = (
    { tracer }: ReturnType<typeof tracerFixture>,
    ...commits: Sha[]
  ) =>
    expect
      .poll(() =>
        commits.every((commit) => {
          const trace = tracer.get(history.wt, commit);
          return trace && trace.circumstance !== 'looking-up';
        }),
      )
      .toBe(true);

  it('shows the local number while GitHub is asked, then its answer beside it', async () => {
    const commit = history.commit('Fix it (#7)');
    push();
    const fixture = tracerFixture({ say: () => ({ pulls: [merged(12)] }) });
    fixture.hold();
    const { tracer } = fixture;
    expect(tracer.get(history.wt, commit)).toBeUndefined();
    tracer.watch('editor', history.wt, [commit]);
    expect(withoutPulls(tracer.get(history.wt, commit))).toEqual({
      isStored: false,
      circumstance: 'looking-up',
    });
    await expect
      .poll(() => withoutPulls(tracer.get(history.wt, commit)))
      .toEqual({
        grade: 'unconfirmed',
        number: 7,
        url: 'https://github.com/o/r/pull/7',
        host: 'github.com',
        isStored: false,
        circumstance: 'looking-up',
      });
    const changes = fixture.state.changes;
    fixture.release();
    await settled(fixture, commit);
    expect(withoutPulls(tracer.get(history.wt, commit))).toEqual({
      grade: 'confirmed',
      number: 12,
      url: 'https://github.com/o/r/pull/12',
      localNumber: 7,
      host: 'github.com',
      isStored: false,
    });
    expect(fixture.state.changes).toBeGreaterThan(changes);
  });

  it('asks about each commit once, and never again when the store knows it', async () => {
    const one = history.commit('One (#7)');
    const two = history.commit('Two');
    push();
    const first = tracerFixture({
      say: (commit) => (commit === one ? { pulls: [merged(12)] } : undefined),
    });
    first.tracer.watch('a', history.wt, [one, two]);
    first.tracer.watch('b', history.wt, [two]);
    await settled(first, one, two);
    first.tracer.watch('a', history.wt, [two, one]);
    await settled(first, one, two);
    expect(first.asked.sort()).toEqual([`o ${one}`, `o ${two}`].sort());
    await expect
      .poll(() => first.tracer.get(history.wt, one)?.localNumber)
      .toBe(7);

    const second = tracerFixture({ store: first.store });
    second.tracer.watch('a', history.wt, [one, two]);
    await settled(second, one, two);
    expect(second.asked).toEqual([]);
    expect(withoutPulls(second.tracer.get(history.wt, one))).toEqual({
      grade: 'confirmed',
      number: 12,
      url: 'https://github.com/o/r/pull/12',
      localNumber: 7,
      host: 'github.com',
      isStored: true,
    });
    expect(withoutPulls(second.tracer.get(history.wt, two))).toEqual({
      grade: 'none',
      host: 'github.com',
      isStored: true,
    });
    expect(second.calls.some((call) => call.includes('log'))).toBe(false);
    second.tracer.ask(history.wt, one);
    expect(second.tracer.get(history.wt, one)?.circumstance).toBeUndefined();
    second.hold();
    second.tracer.ask(history.wt, two);
    expect(withoutPulls(second.tracer.get(history.wt, two))).toEqual({
      grade: 'none',
      host: 'github.com',
      isStored: true,
      circumstance: 'looking-up',
    });
    await expect.poll(() => second.asked).toEqual([`o ${two}`]);
    second.release();
  });

  it('reads a stored local answer instead of applying the rules, and asks', async () => {
    const commit = history.commit('Fix it (#7)');
    push();
    const first = tracerFixture({
      say: () => ({ kind: 'failed', reason: 'x' }),
    });
    first.tracer.watch('a', history.wt, [commit]);
    await expect
      .poll(() => first.tracer.get(history.wt, commit)?.number)
      .toBe(7);
    const second = tracerFixture({
      store: first.store,
      say: () => ({ kind: 'failed', reason: 'x' }),
    });
    second.tracer.watch('a', history.wt, [commit]);
    await settled(second, commit);
    expect(second.tracer.get(history.wt, commit)).toMatchObject({
      number: 7,
      host: 'github.com',
      isStored: true,
      circumstance: 'unreachable',
    });
    await second.quiet();
    expect(second.asked).toEqual([`o ${commit}`]);
    expect(
      second.calls.some((call) => call.includes('--no-walk=unsorted')),
    ).toBe(false);
  });

  it('asks each repository about the commits only it contains', async () => {
    const shared = history.commit('Shared');
    push('up', 'upstream');
    const own = history.commit('In the fork');
    push('fork');
    const fixture = tracerFixture();
    fixture.tracer.watch('a', history.wt, [shared, own]);
    await settled(fixture, shared, own);
    expect(fixture.asked.sort()).toEqual([`fork ${own}`, `up ${shared}`]);
  });

  it('asks nobody about a commit on no remote, until the user does', async () => {
    push();
    const commit = history.commit('Not pushed (#7)');
    const fixture = tracerFixture({ say: () => ({ known: false }) });
    fixture.tracer.watch('a', history.wt, [commit]);
    await settled(fixture, commit);
    const unpushed = {
      grade: 'unconfirmed',
      number: 7,
      circumstance: 'not-on-remote',
      isStored: false,
    };
    expect(withoutPulls(fixture.tracer.get(history.wt, commit))).toEqual(
      unpushed,
    );
    expect(fixture.asked).toEqual([]);
    fixture.tracer.ask(history.wt, commit);
    fixture.tracer.ask(history.wt, commit);
    fixture.tracer.watch('a', history.wt, []);
    await settled(fixture, commit);
    await fixture.quiet();
    expect(fixture.asked).toEqual([`o ${commit}`]);
    expect(
      fixture.calls.filter((call) => call.includes('--no-walk=unsorted')),
    ).toHaveLength(1);
    expect(withoutPulls(fixture.tracer.get(history.wt, commit))).toEqual({
      ...unpushed,
      host: 'github.com',
      url: 'https://github.com/o/r/pull/7',
    });
  });

  it('stores no local answer while no repository is chosen', async () => {
    const commit = history.commit('Fix it (#7)');
    history.repository.run(['config', 'remote.a.url', github('a')]);
    history.repository.run(['config', 'remote.b.url', github('b')]);
    history.repository.run(['update-ref', 'refs/remotes/a/x', 'HEAD']);
    history.repository.run(['update-ref', 'refs/remotes/b/x', 'HEAD']);
    const fixture = tracerFixture();
    fixture.tracer.watch('a', history.wt, [commit]);
    await settled(fixture, commit);
    expect(withoutPulls(fixture.tracer.get(history.wt, commit))).toEqual({
      grade: 'unconfirmed',
      number: 7,
      circumstance: 'remote-undecided',
      isStored: false,
    });
    expect((await fixture.store.stats()).entries).toBe(0);
  });

  it('ends a job once no view shows any of its commits', async () => {
    const one = history.commit('One');
    const two = history.commit('Two');
    push();
    const fixture = tracerFixture({ say: () => ({ pulls: [merged(12)] }) });
    fixture.hold();
    fixture.tracer.watch('a', history.wt, [one, two]);
    fixture.tracer.watch('b', history.wt, [two]);
    await expect.poll(() => fixture.asked.length).toBe(2);
    fixture.tracer.watch('a', history.wt, []);
    expect(fixture.signals.some((signal) => signal?.aborted)).toBe(false);
    fixture.tracer.unwatch('b');
    // What is on its way is answered; the job has ended all the same.
    expect(fixture.signals.some((signal) => signal?.aborted)).toBe(false);
    fixture.release();
    await settled(fixture, one, two);
    await fixture.quiet();
    expect(fixture.asked).toHaveLength(2);
    fixture.state.isQueued = true;
    const three = history.commit('Three');
    push();
    fixture.tracer.watch('a', history.wt, [three]);
    await fixture.quiet();
    fixture.tracer.unwatch('a');
    await fixture.quiet();
    expect(fixture.tracer.get(history.wt, three)?.circumstance).toBe(
      'not-looked-up',
    );
    fixture.state.isQueued = false;
    await fixture.quiet();
    expect(fixture.asked).toHaveLength(2);
  });

  it('starts afresh for a commit that comes back, whatever the ended job left', async () => {
    const commit = history.commit('One (#7)');
    push();
    const fixture = tracerFixture();
    fixture.tracer.watch('a', history.wt, [commit]);
    fixture.tracer.unwatch('a');
    await fixture.quiet();
    fixture.tracer.watch('a', history.wt, [commit]);
    await expect
      .poll(() => fixture.tracer.get(history.wt, commit))
      .toMatchObject({ grade: 'none' });
  });

  it("ends the jobs of a worktree a view left, not the user's request", async () => {
    const commit = history.commit('One');
    push();
    const other = historyFixture();
    try {
      const fixture = tracerFixture();
      fixture.state.isQueued = true;
      fixture.hold();
      fixture.tracer.watch('a', history.wt, [commit]);
      await fixture.quiet();
      fixture.tracer.ask(history.wt, commit);
      await fixture.quiet();
      fixture.tracer.watch('a', other.wt, []);
      await fixture.quiet();
      fixture.state.isQueued = false;
      await expect.poll(() => fixture.asked.length).toBe(1);
      await fixture.quiet();
      expect(fixture.signals.map((signal) => signal?.aborted)).toEqual([false]);
      fixture.tracer.dispose();
      expect(fixture.signals[0]?.aborted).toBe(true);
      fixture.release();
    } finally {
      other.dispose();
    }
  });

  it('skips the id of lines that are in no commit', async () => {
    push();
    const fixture = tracerFixture();
    const zeros = '0'.repeat(40);
    fixture.tracer.watch('a', history.wt, [zeros]);
    fixture.tracer.ask(history.wt, zeros);
    expect(fixture.tracer.get(history.wt, zeros)).toBeUndefined();
    expect(fixture.calls).toEqual([]);
  });

  it('makes background calls only', async () => {
    history.on('side', 'HEAD');
    const inner = history.commit('Inner');
    history.on('main');
    history.merge('side', 'Merge pull request #9 from o/side');
    push();
    const background: unknown[] = [];
    const base = testRunner();
    const runner: GitRunner = {
      ...base,
      run: (wt, args, options) => {
        background.push(options?.background);
        return base.run(wt, args, options);
      },
    };
    const fixture = tracerFixture({ runner });
    fixture.tracer.watch('a', history.wt, [inner]);
    await expect
      .poll(() => withoutPulls(fixture.tracer.get(history.wt, inner)))
      .toEqual({
        grade: 'none',
        localNumber: 9,
        host: 'github.com',
        isStored: false,
      });
    expect(new Set(background)).toEqual(new Set([true]));
  });

  it('judges by the default branch GitHub named, once it is known', async () => {
    history.on('side', 'HEAD');
    const inner = history.commit('Inner');
    history.on('main');
    history.merge('side', 'Merge pull request #9 from o/side');
    push();
    history.on('side');
    const fixture = tracerFixture();
    fixture.state.defaultBranch = 'main';
    const start = history.repository.text(['rev-parse', 'HEAD~1']);
    fixture.tracer.watch('a', history.wt, [start]);
    await settled(fixture, start);
    fixture.tracer.watch('a', history.wt, [inner]);
    await expect
      .poll(() => fixture.tracer.get(history.wt, inner)?.localNumber)
      .toBe(9);
  });

  it('keeps "no pull request" out of the store when nothing says the remote is right', async () => {
    const commit = history.repository.head();
    history.repository.run(['config', 'remote.origin.url', github('fork')]);
    history.repository.run(['config', 'remote.upstream.url', github('up')]);
    const fixture = tracerFixture();
    fixture.tracer.watch('a', history.wt, [commit]);
    await settled(fixture, commit);
    expect(fixture.asked).toEqual([`up ${commit}`]);
    expect(fixture.tracer.get(history.wt, commit)?.grade).toBe('none');
    expect((await fixture.store.stats()).entries).toBe(0);
    history.repository.run(['update-ref', 'refs/remotes/upstream/x', 'HEAD']);
    await fixture.tracer.refsChanged(history.wt);
    await expect.poll(() => fixture.asked.length).toBe(2);
    await expect
      .poll(async () => (await fixture.store.stats()).entries)
      // That answer, and that the local rules have ended.
      .toBe(2);
  });

  it('survives an answer whose time no entry can hold', async () => {
    const commit = history.commit('One');
    push();
    const fixture = tracerFixture({
      say: () => ({ pulls: [{ ...merged(12), mergedAt: 2 ** 40 }] }),
    });
    fixture.tracer.watch('a', history.wt, [commit]);
    await settled(fixture, commit);
    expect(fixture.tracer.get(history.wt, commit)?.grade).toBe('confirmed');
  });
});
