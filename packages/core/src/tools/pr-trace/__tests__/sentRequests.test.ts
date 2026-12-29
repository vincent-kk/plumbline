// filid:contract AC-pr-trace-sent
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GithubClient, GithubFailure } from '#core/tools/github';
import { createPullsLookup } from '../lib/lookup/createPullsLookup';
import { UPSTREAM } from './helpers/historyFixture';
import { merged, tracerFixture } from './helpers/tracerFixture';
import { watchedCommit } from './helpers/watchedCommit';

type Fixture = ReturnType<typeof tracerFixture>;

describe('a request whose commit left the screen', () => {
  let on: ReturnType<typeof watchedCommit>;
  beforeEach(() => {
    on = watchedCommit('Fix (#12)');
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.commit);
  });
  afterEach(() => on.history.dispose());

  const say = () => ({ pulls: [merged(12)] });
  /** Shows a commit alone. */
  const go = ({ tracer }: Fixture, commit = on.commit) =>
    tracer.watch('a', on.wt, [commit]);

  it('is answered, so that a cursor on its way back asks nothing again', async () => {
    const commits = Array.from({ length: 6 }, (_, at) =>
      on.history.commit(`Line ${at}`),
    );
    on.setRef('origin/main', commits.at(-1)!);
    const fixture = tracerFixture({ say });
    fixture.hold();
    for (const [at, commit] of commits.entries()) {
      go(fixture, commit);
      await expect.poll(() => fixture.asked).toHaveLength(at + 1);
    }
    fixture.release();
    const numbers = () =>
      commits.map((one) => fixture.tracer.get(on.wt, one)?.number);
    await expect.poll(numbers).toEqual(commits.map(() => 12));
    for (const commit of [...commits].reverse()) {
      go(fixture, commit);
      await fixture.quiet();
    }
    expect(fixture.asked).toHaveLength(commits.length);
    // The next window finds them in the store.
    const later = tracerFixture({ store: fixture.store });
    later.tracer.watch('a', on.wt, commits);
    await later.quiet();
    expect(later.asked).toEqual([]);
  });

  it('is waited for by a commit that comes back', async () => {
    const fixture = tracerFixture({ say });
    fixture.hold();
    go(fixture);
    await expect.poll(() => fixture.asked).toHaveLength(1);
    fixture.tracer.unwatch('a');
    fixture.tracer.watch('b', on.wt, [on.commit]);
    await fixture.quiet();
    expect(on.trace(fixture)?.circumstance).toBe('looking-up');
    fixture.release();
    await expect.poll(() => on.trace(fixture)?.number).toBe(12);
    await fixture.quiet();
    expect(fixture.asked).toHaveLength(1);
  });

  it('is asked for once by a commit that comes back before it left', async () => {
    const fixture = tracerFixture({ say });
    fixture.state.isQueued = true;
    go(fixture);
    await fixture.quiet();
    fixture.tracer.unwatch('a');
    go(fixture);
    await fixture.quiet();
    expect(fixture.asked).toEqual([]);
    fixture.state.isQueued = false;
    await expect.poll(() => on.trace(fixture)?.number).toBe(12);
    await fixture.quiet();
    expect(fixture.asked).toHaveLength(1);
  });

  it('is followed by none for the number in the title, until the commit is back', async () => {
    const fixture = tracerFixture();
    fixture.state.sayNumbers = () => ({
      pulls: [merged(12)],
    });
    fixture.hold();
    fixture.tracer.watch('a', on.wt, [on.commit]);
    await expect.poll(() => fixture.asked).toHaveLength(1);
    fixture.tracer.unwatch('a');
    fixture.release();
    await fixture.quiet();
    expect(fixture.askedNumbers).toEqual([]);
    // Its title names one, so "no pull request" would be wrong.
    expect(on.trace(fixture)?.grade).not.toBe('none');
    fixture.tracer.watch('a', on.wt, [on.commit]);
    await expect.poll(() => fixture.askedNumbers).toEqual([[12]]);
    await fixture.quiet();
    expect(on.trace(fixture)?.number).toBe(12);
  });

  it.each([
    ['forget', ({ tracer }: Fixture) => tracer.forget()],
    ['dispose', ({ tracer }: Fixture) => tracer.dispose()],
    [
      'changed references',
      async ({ tracer }: Fixture) => {
        on.setRef('origin/other', on.commit);
        await tracer.refsChanged(on.wt);
      },
    ],
  ])('is ended by %s', async (_, act: (fixture: Fixture) => unknown) => {
    const fixture = tracerFixture({ say });
    fixture.hold();
    go(fixture);
    await expect.poll(() => fixture.asked).toHaveLength(1);
    fixture.tracer.unwatch('a');
    await fixture.quiet();
    expect(fixture.signals[0]?.aborted).toBe(false);
    await act(fixture);
    expect(fixture.signals[0]?.aborted).toBe(true);
    fixture.release();
    await fixture.quiet();
    // The number that is left is the one of the title.
    expect(on.trace(fixture)?.grade).not.toBe('confirmed');
  });

  it('tells of a limit although others beside it were ended', async () => {
    const answers: GithubFailure[] = [
      { kind: 'cancelled' },
      { kind: 'rate-limited' } as GithubFailure,
    ];
    const client = {
      pullsOfCommit: async () => ({ ok: false, error: answers.shift()! }),
    } as unknown as Pick<GithubClient, 'pullsOfCommit' | 'pullsOfCommits'>;
    const lookup = createPullsLookup(client);
    const ids = ['a', 'b'].map((letter) => letter.repeat(40));
    const enterprise = { ...UPSTREAM, kind: 'enterprise' as const };
    const failure = await lookup(enterprise, ids, () => undefined);
    expect(failure?.kind).toBe('rate-limited');
  });
});
