// filid:contract AC-pr-trace-joined
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#core/__tests__/helpers/countingRunner';
import { createMemoryCacheStore } from '#core/tools/cache-store/lib/memory/createMemoryCacheStore';
import { merged, tracerFixture } from './helpers/tracerFixture';
import { watchedCommit } from './helpers/watchedCommit';

describe("the user's request beside a running lookup", () => {
  let on: ReturnType<typeof watchedCommit>;
  beforeEach(() => {
    on = watchedCommit();
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.commit);
  });
  afterEach(() => on.history.dispose());

  it('is answered by the request that is on its way', async () => {
    const fixture = tracerFixture({ say: () => ({ pulls: [merged(12)] }) });
    fixture.hold();
    fixture.tracer.watch('a', on.wt, [on.commit]);
    await expect.poll(() => fixture.asked.length).toBe(1);
    fixture.tracer.ask(on.wt, on.commit);
    await fixture.quiet();
    expect(on.trace(fixture)?.circumstance).toBe('looking-up');
    fixture.release();
    await expect.poll(() => on.trace(fixture)?.number).toBe(12);
    await fixture.quiet();
    expect(on.trace(fixture)?.circumstance).toBeUndefined();
    expect(fixture.asked).toHaveLength(1);
  });

  it('is sent when that one is ended before it left', async () => {
    const fixture = tracerFixture({ say: () => ({ pulls: [merged(12)] }) });
    fixture.state.isQueued = true;
    fixture.tracer.watch('a', on.wt, [on.commit]);
    await fixture.quiet();
    fixture.tracer.ask(on.wt, on.commit);
    await fixture.quiet();
    fixture.tracer.unwatch('a');
    await fixture.quiet();
    expect(on.trace(fixture)?.circumstance).toBe('looking-up');
    expect(fixture.asked).toEqual([]);
    fixture.state.isQueued = false;
    await expect.poll(() => on.trace(fixture)?.number).toBe(12);
    expect(fixture.asked).toHaveLength(1);
  });

  it('is answered by one whose view is gone', async () => {
    const fixture = tracerFixture({ say: () => ({ pulls: [merged(12)] }) });
    fixture.hold();
    fixture.tracer.watch('a', on.wt, [on.commit]);
    await expect.poll(() => fixture.asked.length).toBe(1);
    fixture.tracer.ask(on.wt, on.commit);
    await fixture.quiet();
    fixture.tracer.unwatch('a');
    expect(on.trace(fixture)?.circumstance).toBe('looking-up');
    fixture.release();
    await expect.poll(() => on.trace(fixture)?.number).toBe(12);
    await fixture.quiet();
    expect(fixture.asked).toHaveLength(1);
  });

  it('answers a slower lookup of the same commit, which does not wait for the others', async () => {
    const base = testRunner();
    let isFirst = true;
    const fixture = tracerFixture({
      say: () => ({ pulls: [merged(12)] }),
      runner: {
        ...base,
        run: async (wt, args, options) => {
          const isSlow = isFirst;
          isFirst = false;
          await new Promise((done) => setTimeout(done, isSlow ? 500 : 0));
          return base.run(wt, args, options);
        },
      },
    });
    fixture.hold();
    fixture.tracer.watch('a', on.wt, [on.main, on.commit]);
    fixture.tracer.ask(on.wt, on.commit);
    await expect.poll(() => fixture.asked.length).toBe(2);
    await fixture.quiet();
    expect(fixture.asked).toEqual([`o ${on.commit}`, `o ${on.main}`]);
    fixture.release();
    await expect.poll(() => on.trace(fixture)?.number).toBe(12);
  });

  it('is not sent when all work ended while it waited', async () => {
    const fixture = tracerFixture();
    fixture.hold();
    fixture.tracer.watch('a', on.wt, [on.commit]);
    await expect.poll(() => fixture.asked.length).toBe(1);
    fixture.tracer.ask(on.wt, on.commit);
    await fixture.quiet();
    fixture.tracer.dispose();
    fixture.release();
    await fixture.quiet();
    expect(fixture.asked).toHaveLength(1);
  });
});

describe('a lookup beside one that was just ended', () => {
  let on: ReturnType<typeof watchedCommit>;
  beforeEach(() => {
    on = watchedCommit();
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.commit);
  });
  afterEach(() => on.history.dispose());

  it('is sent when that one was ended before its request', async () => {
    const base = createMemoryCacheStore();
    let open: () => void = () => undefined;
    const gate = new Promise<void>((done) => (open = done));
    let reads = 0;
    const fixture = tracerFixture({
      say: () => ({ pulls: [merged(12)] }),
      store: {
        ...base,
        get: async (...args) => {
          reads += 1;
          await gate;
          return base.get(...args);
        },
      },
    });
    fixture.tracer.watch('a', on.wt, [on.commit]);
    await expect.poll(() => reads).toBeGreaterThan(0);
    await fixture.quiet();
    const before = reads;
    fixture.tracer.unwatch('a');
    fixture.tracer.watch('b', on.wt, [on.commit]);
    await expect.poll(() => reads).toBeGreaterThan(before);
    await fixture.quiet();
    open();
    await expect.poll(() => on.trace(fixture)?.number).toBe(12);
    expect(fixture.asked).toHaveLength(1);
  });
});
