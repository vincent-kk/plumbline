// filid:contract AC-pr-trace-reach
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  countingRunner,
  testRunner,
} from '#core/__tests__/helpers/countingRunner';
import type { GitRunner, Sha } from '#core/tools/git';
import { createReach } from '../lib/reach/createReach';
import { listOutside } from '../lib/reach/listOutside';
import { historyFixture, skewedHistory } from './helpers/historyFixture';

/** Tells the quick call from the walk of everything the references contain. */
const kindOf = (call: string[]) => (call.includes('--not') ? 'quick' : 'walk');

describe('which commits a remote contains', () => {
  let history: ReturnType<typeof historyFixture>;
  beforeEach(() => (history = historyFixture()));
  afterEach(() => history.dispose());

  const setRef = (name: string, id: Sha) =>
    history.repository.run(['update-ref', `refs/remotes/${name}`, id]);
  const outsideOf = async (
    commits: Sha[],
    remote?: string,
    runner: GitRunner = testRunner(),
  ) => {
    const found = await createReach(runner).outside(
      history.wt,
      commits,
      remote,
    );
    return found.ok ? found.value : found.error;
  };

  it('tells the commits of one remote and those of any', async () => {
    const first = history.repository.head();
    const second = history.commit('Second');
    const third = history.commit('Third');
    const all = [third, first, second];
    expect(await outsideOf(all)).toEqual(all);
    setRef('origin/main', first);
    setRef('work/a/b', second);
    expect(await outsideOf(all)).toEqual([third]);
    expect(await outsideOf(all, 'origin')).toEqual([third, second]);
    expect(await outsideOf(all, 'work')).toEqual([third]);
    expect(await outsideOf(all, 'wor')).toEqual(all);
  });

  it('finds a commit whose clock ran ahead, which the quick call misses', async () => {
    const { early } = skewedHistory(history.repository, 'origin/main');
    const quick = await listOutside(
      testRunner(),
      history.wt,
      [early],
      '--remotes',
    );
    expect(quick).toEqual({ ok: true, value: [early] });
    expect(await outsideOf([early])).toEqual([]);
    expect(await outsideOf([early], 'origin')).toEqual([]);
  });

  it('passes over broken references', async () => {
    const pushed = history.repository.head();
    const local = history.commit('Not pushed');
    setRef('origin/main', pushed);
    const folder = path.join(history.wt.gitDir, 'refs/remotes/origin');
    fs.writeFileSync(path.join(folder, 'lost'), `${'d'.repeat(40)}\n`);
    fs.writeFileSync(path.join(folder, 'junk'), 'no reference\n');
    expect(await outsideOf([pushed, local], 'origin')).toEqual([local]);
  });

  it('walks only for commits the quick call puts outside, and once for all', async () => {
    const pushed = history.repository.head();
    setRef('origin/main', pushed);
    const local = [history.commit('One'), history.commit('Two')];
    const { runner, calls } = countingRunner();
    const reach = createReach(runner);
    await reach.outside(history.wt, [pushed], undefined);
    await reach.outside(history.wt, [pushed], undefined);
    expect(calls.map(kindOf)).toEqual(['quick']);
    await reach.outside(history.wt, [pushed, ...local], undefined);
    expect(calls.map(kindOf)).toEqual(['quick', 'quick', 'walk']);
  });

  it('remembers the answers for all worktrees of a repository until it is told to forget', async () => {
    const { wt } = history;
    const local = history.commit('Not pushed');
    const { runner, calls } = countingRunner();
    const reach = createReach(runner);
    const ask = async () => {
      const found = await reach.outside(wt, [local], undefined);
      return found.ok && found.value;
    };
    await Promise.all([ask(), ask()]);
    const made = calls.length;
    setRef('origin/main', local);
    expect(await ask()).toEqual([local]);
    reach.forget('/another/.git');
    expect(await ask()).toEqual([local]);
    const linked = { ...wt, gitDir: `${wt.gitDir}/worktrees/linked` };
    expect(await reach.outside(linked, [local], undefined)).toMatchObject({
      value: [local],
    });
    expect(calls).toHaveLength(made);
    reach.forget(wt.commonDir);
    expect(await ask()).toEqual([]);
    expect(await reach.outside(linked, [local], undefined)).toMatchObject({
      value: [],
    });
  });

  it('does not remember an answer that comes after it was told to forget', async () => {
    const commit = history.repository.head();
    const inner = testRunner();
    let onWalked = () => {};
    const runner: GitRunner = {
      ...inner,
      stream: async function* (...args) {
        yield* inner.stream(...args);
        setRef('origin/main', commit);
        onWalked();
      },
    };
    const reach = createReach(runner);
    onWalked = () => reach.forget(history.wt.commonDir);
    const ask = () => reach.outside(history.wt, [commit], undefined);
    expect(await ask()).toEqual({ ok: true, value: [commit] });
    expect(await ask()).toEqual({ ok: true, value: [] });
  });

  it('keeps the answers asked for last, and gives all that were asked for at once', async () => {
    const pushed = history.repository.head();
    setRef('origin/main', pushed);
    const local = Array.from({ length: 6 }, (_, at) => history.commit(`${at}`));
    const { runner, calls } = countingRunner();
    const reach = createReach(runner, 2);
    const ask = async (commits: readonly Sha[]) => {
      const found = await reach.outside(history.wt, commits, undefined);
      return found.ok && found.value;
    };
    expect(await ask([local[0] ?? '', pushed])).toEqual([local[0]]);
    expect(await ask([pushed, ...local])).toEqual(local);
    const made = calls.length;
    expect(await ask(local.slice(-2))).toEqual(local.slice(-2));
    expect(calls).toHaveLength(made);
    expect(await ask(local.slice(0, 1))).toEqual(local.slice(0, 1));
    expect(calls).toHaveLength(made + 2);
  });

  it('fails for a commit the repository does not have', async () => {
    setRef('origin/main', history.repository.head());
    expect(await outsideOf(['d'.repeat(40)])).toMatchObject({ kind: 'fatal' });
  });

  it('stops the walk once every commit was met', async () => {
    const [a, b, c] = ['a', 'b', 'c'].map((digit) => digit.repeat(40));
    let isPastTheLast = false;
    const runner: GitRunner = {
      ...testRunner(),
      run: async () => ({ ok: true, value: Buffer.from(`${a}\n${b}\n`) }),
      stream: async function* () {
        yield Buffer.from(`${c}\n${a?.slice(0, 7)}`);
        yield Buffer.from(`${a?.slice(7)}\n`);
        yield Buffer.from(`${b}\n`);
        isPastTheLast = true;
        yield Buffer.from(`${c}\n`);
      },
    };
    expect(await outsideOf([a ?? '', b ?? ''], undefined, runner)).toEqual([]);
    expect(isPastTheLast).toBe(false);
  });

  it('gives a failure of either call, and remembers none', async () => {
    const { wt } = history;
    const local = history.commit('Not pushed');
    const abort = new AbortController();
    const inner = testRunner();
    let isAborting = true;
    const runner: GitRunner = {
      ...inner,
      stream: (...args) => {
        if (isAborting) {
          abort.abort();
        }
        return inner.stream(...args);
      },
    };
    const reach = createReach(runner);
    const cancelled = { ok: false, error: { kind: 'cancelled' } };
    const { signal } = abort;
    expect(await reach.outside(wt, [local], undefined, signal)).toEqual(
      cancelled,
    );
    expect(await reach.outside(wt, [local], undefined, signal)).toEqual(
      cancelled,
    );
    isAborting = false;
    expect(await reach.outside(wt, [local], undefined)).toEqual({
      ok: true,
      value: [local],
    });
  });

  it('makes background calls only', async () => {
    const seen: unknown[] = [];
    const inner = testRunner();
    const runner: GitRunner = {
      ...inner,
      run: (wt, args, options) => {
        seen.push(options?.background);
        return inner.run(wt, args, options);
      },
      stream: (wt, args, options) => {
        seen.push(options?.background);
        return inner.stream(wt, args, options);
      },
    };
    await outsideOf([history.repository.head()], undefined, runner);
    expect(seen).toEqual([true, true]);
  });
});
