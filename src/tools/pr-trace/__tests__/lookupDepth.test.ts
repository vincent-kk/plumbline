// filid:contract AC-pr-trace-depth
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { merged, open, tracerFixture } from './helpers/tracerFixture';
import { watchedCommit } from './helpers/watchedCommit';

type Fixture = ReturnType<typeof tracerFixture>;

describe('how far a commit is looked up', () => {
  let on: ReturnType<typeof watchedCommit>;
  beforeEach(() => {
    on = watchedCommit('Fix (#12)\n\nFollows #5');
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.commit);
  });
  afterEach(() => on.history.dispose());

  /** A tracer that asks nothing by itself. */
  const silent = (options: Parameters<typeof tracerFixture>[0] = {}) => {
    const fixture = tracerFixture(options);
    fixture.state.mayAsk = false;
    return fixture;
  };
  const focus = async (fixture: Fixture) => {
    fixture.tracer.watch('a', on.wt, [on.commit]);
    await fixture.quiet();
  };
  const list = async (fixture: Fixture) => {
    fixture.tracer.watch('list', on.wt, [], { knownOnly: [on.commit] });
    await fixture.quiet();
  };
  const sent = ({ asked, askedNumbers }: Fixture) => [
    asked.length,
    askedNumbers.length,
  ];
  /** A store that has the answer of GitHub, a merged pull request. */
  const filled = async (say = () => ({ pulls: [merged(12)] })) => {
    const fixture = tracerFixture({ say });
    await on.show(fixture);
    return fixture.store;
  };

  it('shows the local number and sends nothing while nothing may be asked', async () => {
    const fixture = silent();
    const focusing = focus(fixture);
    // Nobody is asked, so nothing is waited for.
    expect(on.trace(fixture)?.circumstance).not.toBe('looking-up');
    await focusing;
    expect(on.trace(fixture)).toMatchObject({
      grade: 'unconfirmed',
      number: 12,
      circumstance: 'not-looked-up',
    });
    const before = [fixture.calls.length, fixture.state.changes];
    await focus(fixture);
    expect([fixture.calls.length, fixture.state.changes]).toEqual(before);
    expect(sent(fixture)).toEqual([0, 0]);
  });

  it('shows a stored answer then, too', async () => {
    const fixture = silent({ store: await filled() });
    await focus(fixture);
    expect(on.trace(fixture)).toMatchObject({
      grade: 'confirmed',
      isStored: true,
    });
    expect(on.trace(fixture)?.circumstance).toBeUndefined();
    const runs = fixture.calls.length;
    await focus(fixture);
    expect([sent(fixture), fixture.calls.length]).toEqual([[0, 0], runs]);
  });

  it('sends what the user asks for, once, and nothing about the numbers in the message', async () => {
    const fixture = silent({ say: () => ({ pulls: [open(12)] }) });
    await focus(fixture);
    await on.ask(fixture);
    expect(on.trace(fixture)?.pulls?.map(({ number }) => number)).toEqual([12]);
    expect(sent(fixture)).toEqual([1, 0]);
    // What was open may be merged by now, and still nobody asked.
    on.setRef('origin/other', on.commit);
    await on.refsChanged(fixture);
    await focus(fixture);
    fixture.tracer.reopened(on.wt, on.commit);
    await fixture.quiet();
    expect(sent(fixture)).toEqual([1, 0]);
    expect(on.trace(fixture)).toMatchObject({ grade: 'open', number: 12 });
  });

  it('asks when that is allowed again', async () => {
    const fixture = silent();
    await focus(fixture);
    fixture.state.mayAsk = true;
    fixture.tracer.forget();
    await expect.poll(() => fixture.asked).toHaveLength(1);
    await fixture.quiet();
  });

  it('asks again about an open pull request whose page is opened, and no other', async () => {
    const fixture = tracerFixture({ say: () => ({ pulls: [open(12)] }) });
    await on.show(fixture);
    fixture.tracer.reopened(on.wt, on.commit);
    await expect.poll(() => fixture.asked).toHaveLength(2);
    await fixture.quiet();
    const none = tracerFixture();
    await on.show(none);
    none.tracer.reopened(on.wt, on.commit);
    await none.quiet();
    expect(none.asked).toHaveLength(1);
  });

  it('only reads the store for a commit of a list, once', async () => {
    const fixture = tracerFixture({ store: await filled() });
    await list(fixture);
    expect(on.trace(fixture)).toMatchObject({ grade: 'confirmed', number: 12 });
    const bare = tracerFixture();
    await list(bare);
    expect(on.trace(bare)).toEqual(
      expect.objectContaining({ circumstance: 'not-looked-up' }),
    );
    // The local rules did not run.
    expect(on.trace(bare)?.number).toBeUndefined();
    const runs = bare.calls.length;
    const { changes } = bare.state;
    await list(bare);
    expect([bare.calls.length, bare.state.changes]).toEqual([runs, changes]);
    expect(sent(bare)).toEqual([0, 0]);
    on.setRef('origin/other', on.commit);
    await bare.tracer.refsChanged(on.wt);
    await bare.quiet();
    expect(bare.calls.length).toBeGreaterThan(runs + 1);
  });

  it('goes on to GitHub for a commit of a list that a view shows, also at once', async () => {
    const fixture = tracerFixture();
    fixture.tracer.watch('list', on.wt, [], { knownOnly: [on.commit] });
    fixture.tracer.watch('a', on.wt, [on.commit]);
    expect(on.trace(fixture)?.circumstance).toBe('looking-up');
    await expect.poll(() => fixture.asked).toHaveLength(1);
    await fixture.quiet();
    expect(on.trace(fixture)?.circumstance).toBeUndefined();
  });
});
