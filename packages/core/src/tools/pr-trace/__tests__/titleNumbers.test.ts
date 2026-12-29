// filid:contract AC-pr-trace-title-numbers
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryCacheStore } from '#core/tools/cache-store/lib/memory/createMemoryCacheStore';
import type { Sha } from '#core/tools/git';
import {
  merged,
  NOW,
  open,
  tracerFixture,
  withoutPulls,
} from './helpers/tracerFixture';
import { watchedCommit } from './helpers/watchedCommit';

type Fixture = ReturnType<typeof tracerFixture>;

const MERGED_AT = 1_700_000_000;
const URL = 'https://github.com/o/r/pull/7';

describe('the number in the title of a commit GitHub names no pull request for', () => {
  let on: ReturnType<typeof watchedCommit>;
  /** A commit written so many seconds after the merge, and committed much later. */
  let rewritten: (seconds: number, title?: string) => Sha;
  beforeEach(() => {
    on = watchedCommit('Fix (#7)');
    on.setUrl('origin', 'o');
    rewritten = (seconds, title = 'Fix (#7)') => {
      const date = `${MERGED_AT + seconds} +0000`;
      const commit = on.history.commit(title, { GIT_AUTHOR_DATE: date });
      on.setRef('origin/main', commit);
      return commit;
    };
  });
  afterEach(() => on.history.dispose());

  const show = async (fixture: Fixture, ...commits: Sha[]) => {
    fixture.tracer.watch('a', on.wt, commits);
    await fixture.quiet();
    await expect
      .poll(() => commits.map((one) => fixture.tracer.get(on.wt, one)))
      .not.toContainEqual(
        expect.objectContaining({ circumstance: 'looking-up' }),
      );
    await fixture.quiet();
  };
  const traced = (fixture: Fixture, commit: Sha) =>
    withoutPulls(fixture.tracer.get(on.wt, commit));
  /** GitHub names no pull request for a commit, and merged ones for numbers. */
  const setUp = (options: Parameters<typeof tracerFixture>[0] = {}) => {
    const fixture = tracerFixture(options);
    fixture.state.sayNumbers = (numbers) => ({
      pulls: numbers.map((number) => ({ ...merged(number), title: 'Seven' })),
    });
    return fixture;
  };
  const CONFIRMED = {
    ...{ grade: 'confirmed', number: 7, url: URL, isRewritten: true },
    ...{ isStored: false, host: 'github.com' },
  };
  const UNCONFIRMED = {
    ...{ grade: 'unconfirmed', number: 7, url: URL },
    ...{ isStored: false, host: 'github.com' },
  };
  const NONE = { grade: 'none', isStored: false, host: 'github.com' };

  it.each([
    [0, CONFIRMED],
    [60, CONFIRMED],
    [-60, CONFIRMED],
    [61, UNCONFIRMED],
    [-61, UNCONFIRMED],
  ])(
    'is its pull request when it was written %i seconds after the merge, or a doubtful one',
    async (seconds, trace) => {
      const commit = rewritten(seconds);
      const fixture = setUp();
      await show(fixture, commit);
      expect(traced(fixture, commit)).toEqual(trace);
      expect(fixture.tracer.get(on.wt, commit)?.pulls).toEqual([
        {
          ...{ number: 7, url: URL, title: 'Seven', state: 'merged' },
          at: MERGED_AT,
        },
      ]);
    },
  );

  it('is asked for once for all commits of an answer, on the screen or on the cursor', async () => {
    const commits = [
      rewritten(0),
      rewritten(0, 'Other (#8)'),
      rewritten(0, 'Again (#7)'),
      rewritten(0, 'No number'),
    ];
    const fixture = setUp();
    await show(fixture, ...commits);
    expect(fixture.askedNumbers).toEqual([[7, 8]]);
    expect(
      commits.map((one) => fixture.tracer.get(on.wt, one)?.number),
    ).toEqual([7, 8, 7, undefined]);
    expect(traced(fixture, commits[3] ?? '')).toEqual(NONE);
  });

  it.each(['same', 'other'])(
    'is stored with the %s time, so that nothing is asked again',
    async (time) => {
      const commit = rewritten(time === 'same' ? 0 : 900);
      const store = createMemoryCacheStore();
      const first = setUp({ store });
      await show(first, commit);
      const next = setUp({ store });
      await show(next, commit);
      expect([next.asked, next.askedNumbers]).toEqual([[], []]);
      expect(traced(next, commit)).toEqual({
        ...(time === 'same' ? CONFIRMED : UNCONFIRMED),
        isStored: true,
      });
    },
  );

  it('says no pull request, and no number, for an issue or nothing', async () => {
    const commit = rewritten(0);
    const store = createMemoryCacheStore();
    const fixture = tracerFixture({ store });
    fixture.state.sayNumbers = () => ({
      pulls: [],
      noPulls: [7],
    });
    await show(fixture, commit);
    expect(traced(fixture, commit)).toEqual(NONE);
    const next = tracerFixture({ store });
    await show(next, commit);
    expect(traced(next, commit)).toEqual({ ...NONE, isStored: true });
    expect([next.asked, next.askedNumbers]).toEqual([[], []]);
  });

  it('still says what the history names when that was not merged', async () => {
    const commit = rewritten(0);
    const fixture = tracerFixture();
    fixture.state.sayNumbers = () => ({ pulls: [open(7)] });
    await show(fixture, commit);
    expect(traced(fixture, commit)).toEqual({ ...NONE, localNumber: 7 });
  });

  it('is not asked for beside an answer of GitHub, or one it refused already', async () => {
    const commit = rewritten(0);
    const named = setUp({ say: () => ({ pulls: [merged(3)] }) });
    await show(named, commit);
    expect(traced(named, commit)).toMatchObject({ number: 3, localNumber: 7 });
    const closed = { ...open(7), state: 'closed' as const };
    const refused = setUp({ say: () => ({ pulls: [closed] }) });
    await show(refused, commit);
    expect(traced(refused, commit)).toEqual({ ...NONE, localNumber: 7 });
    expect([named, refused].map((one) => one.askedNumbers)).toEqual([[], []]);
  });

  it.each([
    [0, { grade: 'confirmed', isRewritten: true }],
    [61, { grade: 'unconfirmed' }],
  ])(
    'is found in the title of a merge written %i seconds after it, whoever owns the branch',
    async (after, expected) => {
      const commit = rewritten(after, 'Merge pull request #7 from someone/x');
      const fixture = setUp();
      await show(fixture, commit);
      expect(traced(fixture, commit)).toMatchObject({ number: 7, ...expected });
      expect(fixture.askedNumbers).toEqual([[7]]);
    },
  );

  it('never says "no pull request" before its number was asked for', async () => {
    const commit = rewritten(0);
    const fixture = setUp();
    const seen = new Set<string | undefined>();
    const numbers = fixture.state.sayNumbers;
    fixture.state.sayNumbers = (asked) => {
      seen.add(fixture.tracer.get(on.wt, commit)?.grade);
      return numbers(asked);
    };
    await show(fixture, commit);
    expect(seen.size).toBeGreaterThan(0);
    expect([...seen]).not.toContain('none');
  });

  it('is asked for again after a failure, and stored only then', async () => {
    const commit = rewritten(0);
    const store = createMemoryCacheStore();
    const fixture = setUp({ store });
    const right = fixture.state.sayNumbers;
    for (const said of [
      { kind: 'failed', reason: 'status-502' } as const,
      { pulls: [], noPulls: [] },
    ]) {
      fixture.state.sayNumbers = () => said;
      await show(fixture, commit);
      expect(traced(fixture, commit)).toEqual({
        ...UNCONFIRMED,
        circumstance: 'unreachable',
      });
      // Another commit is not held up by it.
      const asked = fixture.asked.length;
      await show(fixture, on.main);
      expect(fixture.asked.length - asked).toBe(asked === 1 ? 1 : 0);
      fixture.state.now += 60;
    }
    fixture.state.sayNumbers = right;
    await show(fixture, commit);
    expect(traced(fixture, commit)).toEqual(CONFIRMED);
    expect(fixture.askedNumbers).toHaveLength(3);
  });

  it('is sure without a branch of the remote only at the same time', async () => {
    const [same, other] = [rewritten(0), rewritten(900)];
    on.prune('origin/main');
    const store = createMemoryCacheStore();
    const fixture = setUp({ store });
    await show(fixture, same, other);
    expect(traced(fixture, same)).toEqual(CONFIRMED);
    expect(traced(fixture, other)).toEqual(UNCONFIRMED);
    const next = setUp({ store });
    await show(next, same, other);
    expect(next.asked).toEqual([`o ${other}`]);
  });

  it('is the only number asked about, whatever else the message names', async () => {
    const body = 'per decision #4\n\nFollows #5';
    const commit = rewritten(0, `Fix (#7)\n\n${body}`);
    const fixture = setUp();
    await show(fixture, commit);
    expect(fixture.askedNumbers).toEqual([[7]]);
    const numbers = (one: Fixture) =>
      one.tracer.get(on.wt, commit)?.pulls?.map(({ number }) => number);
    expect(numbers(fixture)).toEqual([7]);
    const named = setUp({ say: () => ({ pulls: [merged(3)] }) });
    await show(named, commit);
    expect(named.askedNumbers).toEqual([]);
    expect(numbers(named)).toEqual([3]);
  });

  it('ends the lookups of its host when it meets a limit', async () => {
    const commit = rewritten(0);
    const fixture = tracerFixture();
    fixture.state.sayNumbers = () => ({
      ...{ kind: 'rate-limited', retryAfter: 90 },
    });
    await show(fixture, commit);
    expect(traced(fixture, commit)).toMatchObject({
      circumstance: 'unreachable',
      limitedUntil: NOW + 90,
    });
    fixture.tracer.watch('a', on.wt, [on.commit]);
    await fixture.quiet();
    expect(fixture.asked).toHaveLength(1);
    fixture.tracer.dispose();
  });

  it('is asked for again when the user wants a doubtful one looked up', async () => {
    const [doubtful, sure] = [rewritten(900), rewritten(0)];
    const fixture = setUp();
    await show(fixture, doubtful, sure);
    fixture.state.say = () => ({ pulls: [merged(9)] });
    fixture.tracer.ask(on.wt, sure);
    fixture.tracer.ask(on.wt, doubtful);
    await expect
      .poll(() => fixture.tracer.get(on.wt, doubtful)?.number)
      .toBe(9);
    expect(fixture.tracer.get(on.wt, sure)?.number).toBe(7);
  });

  it('is told also when its commit left the screen while it was asked for', async () => {
    const commit = rewritten(0);
    const fixture = setUp();
    let isGone = false;
    const numbers = fixture.state.sayNumbers;
    fixture.state.sayNumbers = (asked) => {
      fixture.tracer.unwatch('a');
      isGone = true;
      return numbers(asked);
    };
    fixture.tracer.watch('a', on.wt, [commit]);
    await expect.poll(() => isGone).toBe(true);
    await fixture.quiet();
    expect(traced(fixture, commit)).toEqual(CONFIRMED);
  });
});
