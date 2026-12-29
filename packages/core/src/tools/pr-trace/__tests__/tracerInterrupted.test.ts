// filid:contract AC-pr-trace-interrupted
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#core/__tests__/helpers/countingRunner';
import type { GitRunner, Sha } from '#core/tools/git';
import { historyFixture } from './helpers/historyFixture';
import { tracerFixture } from './helpers/tracerFixture';

describe('git calls that failed or were ended', () => {
  let history: ReturnType<typeof historyFixture>;
  let one: Sha;
  let two: Sha;
  const setRef = (id: Sha) =>
    history.repository.run(['update-ref', 'refs/remotes/origin/main', id]);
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
    ['rev-list', 1],
    ['log', 1],
    ['rev-parse', 1],
    ['remote', 1],
    // The clock of the computer was set back.
    ['rev-list', -5 * 3600],
  ])(
    'are made again a minute after a failure of git %s, or %d seconds later',
    async (failing, later) => {
      let isBroken = true;
      let failures = 0;
      const inner = testRunner();
      const runner: GitRunner = {
        ...inner,
        run: async (wt, args, options) => {
          if (args[0] !== failing || !isBroken) {
            return inner.run(wt, args, options);
          }
          failures += 1;
          return { ok: false, error: { kind: 'killed', signal: 'SIGKILL' } };
        },
      };
      history.repository.run(['config', 'remote.origin.url', '/srv/r']);
      const fixture = tracerFixture({ runner });
      await watched(fixture, [one]);
      const before = failures;
      expect(before).toBeGreaterThan(0);
      fixture.state.now += 59;
      await watched(fixture, [one]);
      expect(failures).toBe(before);
      isBroken = false;
      fixture.state.now += later;
      await watched(
        fixture,
        [one],
        [{ number: 7, circumstance: 'unsupported-host' }],
      );
    },
  );

  it('are made again for a commit that comes back, without asking GitHub', async () => {
    let release: () => void = () => undefined;
    let gate: Promise<void> | undefined = new Promise<void>(
      (done) => (release = done),
    );
    const inner = testRunner();
    const runner: GitRunner = {
      ...inner,
      run: async (wt, args, options) => {
        if (args[0] === 'log') {
          await gate;
        }
        return inner.run(wt, args, options);
      },
    };
    const fixture = tracerFixture({
      runner,
      say: () => ({ kind: 'auth-required' }),
    });
    const refused = { circumstance: 'auth-required' };
    await watched(fixture, [one], [refused]);
    fixture.tracer.unwatch('a');
    release();
    gate = undefined;
    await fixture.quiet();
    await watched(fixture, [one], [{ ...refused, number: 7 }]);
    expect(fixture.asked).toHaveLength(1);
  });
});
