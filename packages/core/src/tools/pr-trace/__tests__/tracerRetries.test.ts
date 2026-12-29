// filid:contract AC-pr-trace-retries
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Sha } from '#core/tools/git';
import { historyFixture } from './helpers/historyFixture';
import { merged, open, tracerFixture } from './helpers/tracerFixture';

describe('when a commit is asked again', () => {
  let history: ReturnType<typeof historyFixture>;
  let one: Sha;
  let two: Sha;
  const setRef = (id: Sha, name = 'main') =>
    history.repository.run(['update-ref', `refs/remotes/origin/${name}`, id]);
  beforeEach(() => {
    history = historyFixture();
    one = history.commit('One (#7)');
    two = history.commit('Two (#8)');
    history.repository.run([
      'config',
      'remote.origin.url',
      'https://github.com/o/r.git',
    ]);
    setRef(two);
  });
  afterEach(() => history.dispose());

  /** Shows commits and waits for these traces; without them, for the lookups to end. */
  const watched = async (
    { tracer }: ReturnType<typeof tracerFixture>,
    commits: readonly Sha[],
    expected: object[] = commits.map(() => ({ isStored: false })),
  ) => {
    await expect
      .poll(() => {
        tracer.watch('a', history.wt, commits);
        const traces = commits.map((one) => tracer.get(history.wt, one));
        return traces.some((one) => one?.circumstance === 'looking-up')
          ? []
          : traces;
      })
      .toMatchObject(expected);
  };

  it.each([
    ['failed', 'unreachable'],
    ['rate-limited', 'unreachable'],
  ])('is a minute after %s, for all commits', async (kind, circumstance) => {
    const three = history.commit('Three (#9)');
    setRef(three);
    const fixture = tracerFixture({
      say: () => ({ kind, reason: 'x' }) as { kind: 'failed'; reason: string },
    });
    const both = [
      { number: 7, circumstance },
      { number: 8, circumstance },
    ];
    await watched(fixture, [one, two], both);
    const asked = fixture.asked.length;
    fixture.state.say = () => undefined;
    fixture.state.now += 59;
    const all = [...both, { number: 9, circumstance }];
    await watched(fixture, [one, two, three], all);
    const calls = fixture.calls.length;
    await watched(fixture, [three, two, one]);
    expect([fixture.asked.length, fixture.calls.length]).toEqual([
      asked,
      calls,
    ]);
    fixture.state.now += 1;
    await watched(
      fixture,
      [one, two, three],
      [{ grade: 'none' }, { grade: 'none' }, { grade: 'none' }],
    );
  });

  it('is a minute after a commit failed by itself, and others are asked at once', async () => {
    const fixture = tracerFixture({
      say: (commit) =>
        commit === one ? { kind: 'failed', reason: 'x' } : undefined,
    });
    const failed = { number: 7, circumstance: 'unreachable' };
    await watched(fixture, [one], [failed]);
    fixture.state.now += 59;
    await watched(fixture, [one, two], [failed, { grade: 'none' }]);
    expect(fixture.asked).toEqual([`o ${one}`, `o ${two}`]);
    fixture.state.now += 1;
    fixture.state.say = () => undefined;
    await watched(fixture, [one], [{ grade: 'none' }]);
  });

  it('is not without a permission, until everything is forgotten or the user asks', async () => {
    const fixture = tracerFixture({ say: () => ({ kind: 'auth-required' }) });
    const refused = [{ circumstance: 'auth-required' }];
    await watched(fixture, [two], refused);
    fixture.state.now += 1_000_000;
    await watched(fixture, [two], refused);
    expect(fixture.asked).toHaveLength(1);
    fixture.tracer.ask(history.wt, two);
    await expect.poll(() => fixture.asked.length).toBe(2);
    await watched(fixture, [two], refused);
    fixture.state.say = () => ({ pulls: [merged(12)] });
    fixture.tracer.forget();
    await expect
      .poll(() => fixture.tracer.get(history.wt, two)?.number)
      .toBe(12);
  });

  it('is after the references changed, with the old answer shown until then', async () => {
    const fixture = tracerFixture({
      say: (commit) => ({
        pulls: [commit === one ? merged(12) : open(13)],
      }),
    });
    await watched(fixture, [one, two], [{ localNumber: 7 }, { number: 13 }]);
    fixture.asked.length = 0;
    fixture.hold();
    fixture.state.say = () => ({ pulls: [merged(14)] });
    setRef(one, 'other');
    await fixture.tracer.refsChanged(history.wt);
    expect(fixture.tracer.get(history.wt, two)).toMatchObject({
      grade: 'open',
      number: 13,
      circumstance: 'looking-up',
    });
    fixture.release();
    await expect
      .poll(() => fixture.tracer.get(history.wt, two))
      .toMatchObject({ grade: 'confirmed', number: 14 });
    expect(fixture.asked).toEqual([`o ${two}`]);
    expect(fixture.tracer.get(history.wt, one)?.number).toBe(12);
  });

  it('shows that only a closed one was found until a new answer comes', async () => {
    const closed = { ...open(13), state: 'closed' as const };
    const fixture = tracerFixture({ say: () => ({ pulls: [closed] }) });
    await watched(fixture, [two], [{ grade: 'none' }]);
    fixture.hold();
    setRef(one, 'other');
    await fixture.tracer.refsChanged(history.wt);
    expect(fixture.tracer.get(history.wt, two)).toMatchObject({
      grade: 'none',
      circumstance: 'looking-up',
    });
    fixture.release();
  });

  it('is once a commit was pushed', async () => {
    const three = history.commit('Three');
    const fixture = tracerFixture();
    await watched(fixture, [three], [{ circumstance: 'not-on-remote' }]);
    setRef(three);
    await fixture.tracer.refsChanged(history.wt);
    await expect
      .poll(() => fixture.tracer.get(history.wt, three)?.grade)
      .toBe('none');
  });

  it("starts the user's request again when the references change under it", async () => {
    const three = history.commit('Three');
    const fixture = tracerFixture({ say: () => ({ pulls: [open(15)] }) });
    fixture.hold();
    fixture.tracer.ask(history.wt, three);
    await expect.poll(() => fixture.asked.length).toBe(1);
    setRef(one, 'other');
    await fixture.tracer.refsChanged(history.wt);
    expect(fixture.signals[0]?.aborted).toBe(true);
    fixture.release();
    await expect
      .poll(() => fixture.tracer.get(history.wt, three)?.number)
      .toBe(15);
  });

  it('is a day after "no pull request", without hiding the number of the rules', async () => {
    const fixture = tracerFixture();
    const none = [{ grade: 'none' }];
    await watched(fixture, [one], none);
    // The rules may take longer than GitHub.
    await fixture.quiet();
    fixture.state.now += 86_399;
    await watched(fixture, [one], none);
    expect(fixture.asked).toHaveLength(1);
    fixture.state.now += 1;
    fixture.hold();
    fixture.tracer.watch('a', history.wt, [one]);
    expect(fixture.tracer.get(history.wt, one)).toMatchObject({
      grade: 'unconfirmed',
      number: 7,
    });
    await expect.poll(() => fixture.asked.length).toBe(2);
    fixture.release();
  });

  it('is, without a permission, once another remote has the commit', async () => {
    const { repository } = history;
    const fixture = tracerFixture({ say: () => ({ kind: 'auth-required' }) });
    await watched(
      fixture,
      [two],
      [{ number: 8, circumstance: 'auth-required' }],
    );
    repository.run(['config', 'remote.upstream.url', 'git@github.com:up/r']);
    repository.run(['update-ref', 'refs/remotes/upstream/main', two]);
    await fixture.tracer.refsChanged(history.wt);
    await expect.poll(() => fixture.asked).toEqual([`o ${two}`, `up ${two}`]);
  });

  it('is only for the commits a failure left without an answer', async () => {
    // An Enterprise host, where the two are asked one by one and only one is refused.
    history.repository.run([
      'config',
      'remote.origin.url',
      'https://ghe.example/o/r.git',
    ]);
    const fixture = tracerFixture({
      hosts: { enterpriseHosts: ['ghe.example'], sshHostAliases: {} },
      say: (commit) =>
        commit === one ? { pulls: [merged(12)] } : { kind: 'auth-required' },
    });
    await watched(
      fixture,
      [one, two],
      [{ number: 12 }, { circumstance: 'auth-required' }],
    );
    expect(fixture.tracer.get(history.wt, one)?.circumstance).toBeUndefined();
  });

  it('is at once when the settings changed', async () => {
    history.repository.run(['config', 'remote.origin.url', 'git@work:o/r.git']);
    const fixture = tracerFixture();
    await watched(
      fixture,
      [two],
      [{ circumstance: 'host-undecided', host: 'work' }],
    );
    fixture.state.hosts = {
      enterpriseHosts: [],
      sshHostAliases: { work: 'github.com' },
    };
    const changes = fixture.state.changes;
    fixture.tracer.forget();
    expect(fixture.state.changes).toBeGreaterThan(changes);
    await expect
      .poll(() => fixture.tracer.get(history.wt, two)?.grade)
      .toBe('none');
  });
});
