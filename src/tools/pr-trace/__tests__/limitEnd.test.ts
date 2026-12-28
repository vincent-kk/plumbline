// filid:contract AC-pr-trace-limit-end
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPauses } from '../lib/tracer/createPauses';
import { historyFixture, UPSTREAM } from './helpers/historyFixture';
import {
  merged,
  NOW,
  tracerFixture,
  withoutPulls,
} from './helpers/tracerFixture';

describe('a commit on the screen at the limit', () => {
  let history: ReturnType<typeof historyFixture>;
  beforeEach(() => (history = historyFixture()));
  afterEach(() => history.dispose());

  /** Watches a pushed commit whose first lookup meets a limit of one second. */
  const atLimit = async () => {
    const commit = history.repository.head();
    const { repository, wt } = history;
    repository.run(['config', 'remote.origin.url', 'https://github.com/o/r']);
    repository.run(['update-ref', 'refs/remotes/origin/main', commit]);
    const fixture = tracerFixture({
      say: () => ({ kind: 'rate-limited', retryAfter: 1 }),
    });
    fixture.tracer.watch('a', wt, [commit]);
    const trace = () => fixture.tracer.get(wt, commit);
    await expect.poll(() => trace()?.limitedUntil).toBe(NOW + 1);
    fixture.state.say = () => ({ pulls: [merged(12)] });
    return { fixture, trace };
  };
  const pass = (ms: number) => new Promise((done) => setTimeout(done, ms));

  it('is asked again once by itself when the limit ends, not earlier', async () => {
    const { fixture, trace } = await atLimit();
    // The clock of the tracer stands still, so the timer fires early.
    await pass(1200);
    expect(fixture.asked).toHaveLength(1);
    fixture.state.now += 1;
    await expect.poll(() => trace()?.number, { timeout: 5000 }).toBe(12);
    expect(trace()?.limitedUntil).toBeUndefined();
    await pass(1200);
    expect(fixture.asked).toHaveLength(2);
    fixture.tracer.dispose();
  });

  it.each(['a view that moved', 'the user'])(
    'is left alone when that request meets a limit too, until %s asks',
    async (who) => {
      const { fixture, trace } = await atLimit();
      const { tracer, asked, state } = fixture;
      await fixture.quiet();
      state.say = () => ({ kind: 'rate-limited', retryAfter: 1 });
      const isAskedAtEnd = async (requests: number) => {
        state.now += 1;
        await expect.poll(() => asked.length).toBe(requests);
        await fixture.quiet();
      };
      const isLeftAlone = async () => {
        const [{ changes }, requests] = [{ ...state }, asked.length];
        state.now += 1;
        await pass(1500);
        expect(asked).toHaveLength(requests);
        expect(state.changes).toBeGreaterThan(changes);
        expect(withoutPulls(trace())).toEqual({
          host: 'github.com',
          circumstance: 'unreachable',
          isStored: false,
        });
      };
      await isAskedAtEnd(2);
      expect(trace()?.limitedUntil).toBe(NOW + 2);
      await isLeftAlone();
      const commit = history.repository.head();
      if (who === 'the user') {
        tracer.ask(history.wt, commit);
      } else {
        tracer.watch('a', history.wt, [commit]);
      }
      await expect.poll(() => asked.length).toBe(3);
      await fixture.quiet();
      await isAskedAtEnd(4);
      await isLeftAlone();
      tracer.dispose();
    },
  );

  it('is left alone also when the limit of another host ends later', async () => {
    const { repository, wt } = history;
    const here = repository.head();
    const there = history.commit('Elsewhere');
    repository.run(['config', 'remote.origin.url', 'https://github.com/o/r']);
    repository.run(['config', 'remote.lab.url', 'https://ghe.example/p/r']);
    repository.run(['update-ref', 'refs/remotes/origin/main', here]);
    repository.run(['update-ref', 'refs/remotes/lab/main', there]);
    const fixture = tracerFixture({
      hosts: { enterpriseHosts: ['ghe.example'], sshHostAliases: {} },
      say: (commit) => ({
        kind: 'rate-limited',
        retryAfter: commit === here ? 1 : 3,
      }),
    });
    const { asked, state } = fixture;
    fixture.tracer.watch('a', wt, [here, there]);
    const times = () =>
      [`o ${here}`, `p ${there}`].map(
        (one) => asked.filter((other) => other === one).length,
      );
    await expect.poll(times).toEqual([1, 1]);
    await fixture.quiet();
    state.now += 1;
    await expect.poll(times).toEqual([2, 1]);
    await fixture.quiet();
    state.now += 2;
    await expect.poll(times).toEqual([2, 2]);
    await fixture.quiet();
    expect(times()).toEqual([2, 2]);
    fixture.tracer.dispose();
  });

  it('is asked again if any request the repeated one did not follow met the limit', () => {
    let now = NOW;
    const pauses = createPauses(() => now);
    const meet = (isRepeat: boolean) => {
      pauses.start(UPSTREAM, { kind: 'rate-limited', retryAfter: 1 }, isRepeat);
      return pauses.mayRepeat(UPSTREAM);
    };
    expect(pauses.mayRepeat(UPSTREAM)).toBe(true);
    expect([meet(true), meet(false), meet(true)]).toEqual([false, true, true]);
    now += 1;
    expect(meet(true)).toBe(false);
  });

  it.each(['unwatch', 'dispose', 'watch'] as const)(
    'is left alone at the end of the limit after %s of nothing',
    async (last) => {
      const { fixture } = await atLimit();
      if (last === 'watch') {
        fixture.tracer.watch('a', history.wt, []);
      } else {
        fixture.tracer[last]('a');
      }
      fixture.state.now += 1;
      await pass(1500);
      expect(fixture.asked).toHaveLength(1);
      fixture.tracer.dispose();
    },
  );

  it.each(['idle', 'busy'])(
    'keeps one timer, and none after the end of all work while %s',
    async (state) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      try {
        const { fixture, trace } = await atLimit();
        // `vi.waitFor` would move the fake clock on and let the timer fire.
        await expect.poll(() => vi.getTimerCount()).toBe(1);
        const ask = () =>
          fixture.tracer.ask(history.wt, history.repository.head());
        ask();
        await expect.poll(() => trace()?.limitedUntil).toBe(NOW + 1);
        await new Promise((done) => setImmediate(done));
        expect(vi.getTimerCount()).toBe(1);
        if (state === 'busy') {
          ask();
        }
        fixture.tracer.dispose();
        await new Promise((done) => setImmediate(done));
        expect(vi.getTimerCount()).toBe(0);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it('is told to the screen also when only the user may ask about it', async () => {
    const { repository, wt } = history;
    repository.run(['config', 'remote.origin.url', 'https://github.com/o/r']);
    repository.run(['update-ref', 'refs/remotes/origin/main', 'HEAD']);
    const commit = history.commit('Not pushed');
    const fixture = tracerFixture({
      say: () => ({ kind: 'rate-limited', retryAfter: 1 }),
    });
    fixture.tracer.watch('a', wt, [commit]);
    fixture.tracer.ask(wt, commit);
    const end = () => fixture.tracer.get(wt, commit)?.limitedUntil;
    await expect.poll(end).toBe(NOW + 1);
    await fixture.quiet();
    const { changes } = fixture.state;
    fixture.state.now += 1;
    await expect.poll(() => fixture.state.changes).toBeGreaterThan(changes);
    expect(end()).toBeUndefined();
    expect(fixture.asked).toHaveLength(1);
    fixture.tracer.dispose();
  });
});
