// filid:contract AC-pr-trace-limits
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GithubFailure, GithubRepository } from '#core/tools/github';
import { createPauses } from '../lib/tracer/createPauses';
import { historyFixture, UPSTREAM } from './helpers/historyFixture';
import { merged, NOW, tracerFixture } from './helpers/tracerFixture';

const HOUR = 3600;
const limited = (said: { retryAfter?: number; resetAt?: number }) =>
  ({ kind: 'rate-limited', ...said }) as const;

describe('the limit of GitHub', () => {
  it.each<[string, GithubFailure, number]>([
    ['the wait it names', limited({ retryAfter: 90 }), 90],
    ['the time it names', limited({ resetAt: NOW + 600 }), 600],
    ['a minute without a word', limited({}), 60],
    ['a minute for a time that has passed', limited({ resetAt: NOW - 5 }), 60],
    ['a minute for no wait at all', limited({ retryAfter: 0 }), 60],
    ['an hour at most', limited({ retryAfter: 1_000_000 }), HOUR],
    ['an hour at most of a time', limited({ resetAt: NOW * 2 }), HOUR],
  ])('stops the lookups for %s', (_, failure, seconds) => {
    let now = NOW;
    const pauses = createPauses(() => now);
    const shown = { state: 'unreachable', limitedUntil: NOW + seconds };
    expect(pauses.start(UPSTREAM, failure)).toEqual(shown);
    now = NOW + seconds - 1;
    expect(pauses.find(UPSTREAM)).toEqual(shown);
    now = NOW + seconds;
    expect(pauses.find(UPSTREAM)).toBeUndefined();
  });

  it.each<[string, GithubFailure, number]>([
    ['a limit', limited({ retryAfter: 600 }), 600],
    ['a failure', { kind: 'failed', reason: 'x' }, 60],
  ])('ends after %s although the clock is set back', (_, failure, seconds) => {
    let now = NOW;
    const pauses = createPauses(() => now);
    pauses.start(UPSTREAM, failure);
    now = NOW - 5 * HOUR;
    const isLimit = failure.kind === 'rate-limited';
    const end = isLimit ? now + seconds : undefined;
    expect(pauses.limitEnd()).toBe(end);
    expect(pauses.find(UPSTREAM)).toEqual({
      ...{ state: 'unreachable', limitedUntil: end },
    });
    now += seconds;
    expect(pauses.find(UPSTREAM)).toBeUndefined();
  });

  it('holds for the host, also when the user asks, unlike other failures', () => {
    const pauses = createPauses(() => NOW);
    const sibling: GithubRepository = { ...UPSTREAM, repo: 'other' };
    const elsewhere: GithubRepository = { ...UPSTREAM, host: 'ghe.example' };
    pauses.start(UPSTREAM, { kind: 'failed', reason: 'x' });
    expect(pauses.find(UPSTREAM)?.limitedUntil).toBeUndefined();
    expect(pauses.find(sibling)).toBeUndefined();
    pauses.end(UPSTREAM);
    expect(pauses.find(UPSTREAM)).toBeUndefined();
    pauses.start(UPSTREAM, limited({ retryAfter: 90 }));
    pauses.end(UPSTREAM);
    expect(pauses.find(UPSTREAM)).toBeDefined();
    expect(pauses.find(sibling)).toBeDefined();
    expect(pauses.find(elsewhere)).toBeUndefined();
  });
});

describe('a missing permission', () => {
  it('stops the lookups of the repository until the user asks', () => {
    let now = NOW;
    const pauses = createPauses(() => now);
    pauses.start(UPSTREAM, { kind: 'auth-required' });
    now = NOW + 24 * HOUR;
    expect(pauses.find(UPSTREAM)).toEqual({ state: 'auth-required' });
    pauses.end(UPSTREAM);
    expect(pauses.find(UPSTREAM)).toBeUndefined();
  });
});

describe('the end of a limit', () => {
  it('is the latest one told for a host', () => {
    const pauses = createPauses(() => NOW);
    pauses.start(UPSTREAM, limited({ retryAfter: 3000 }));
    pauses.start(UPSTREAM, limited({}));
    expect(pauses.find(UPSTREAM)?.limitedUntil).toBe(NOW + 3000);
  });

  it('does not come sooner because another pause of the host ends', () => {
    const pauses = createPauses(() => NOW);
    pauses.start(UPSTREAM, { kind: 'failed', reason: 'x' });
    pauses.start(UPSTREAM, limited({ retryAfter: 90 }));
    pauses.end(UPSTREAM);
    expect(pauses.find(UPSTREAM)?.limitedUntil).toBe(NOW + 90);
  });

  it('is that of the limit that ends first, and of no other pause', () => {
    let now = NOW;
    const pauses = createPauses(() => now);
    pauses.start(UPSTREAM, { kind: 'failed', reason: 'x' });
    pauses.start({ ...UPSTREAM, repo: 'other' }, { kind: 'auth-required' });
    expect(pauses.limitEnd()).toBeUndefined();
    pauses.start(UPSTREAM, limited({ retryAfter: 90 }));
    pauses.start({ ...UPSTREAM, host: 'b' }, limited({ retryAfter: 70 }));
    expect(pauses.limitEnd()).toBe(NOW + 70);
    now = NOW + 70;
    expect(pauses.limitEnd()).toBe(NOW + 90);
    now = NOW + 90;
    expect(pauses.limitEnd()).toBeUndefined();
  });
});

describe('a commit asked about at the limit', () => {
  let history: ReturnType<typeof historyFixture>;
  beforeEach(() => (history = historyFixture()));
  afterEach(() => history.dispose());

  it.each<[string, GithubFailure, object]>([
    [
      'the limit and its end',
      limited({ retryAfter: 90 }),
      { circumstance: 'unreachable', limitedUntil: NOW + 90 },
    ],
    [
      'the missing permission',
      { kind: 'auth-required' },
      { circumstance: 'auth-required' },
    ],
  ])(
    'tells %s also when only another one was asked about',
    async (_, failure, said) => {
      const { repository, wt } = history;
      const listed = repository.head();
      const commit = history.commit('Another');
      repository.run(['config', 'remote.origin.url', 'https://github.com/o/r']);
      repository.run(['update-ref', 'refs/remotes/origin/main', commit]);
      const fixture = tracerFixture({ say: () => failure });
      const trace = () => fixture.tracer.get(wt, listed);
      fixture.tracer.watch('a', wt, [], { knownOnly: [listed] });
      await fixture.quiet();
      expect(trace()?.circumstance).toBe('not-looked-up');
      fixture.tracer.watch('b', wt, [commit]);
      await expect.poll(trace).toMatchObject(said);
      expect(fixture.asked).toHaveLength(1);
      // Without automatic lookups nobody would ask about it anyway.
      fixture.state.mayAsk = false;
      expect(trace()).toMatchObject({ circumstance: 'not-looked-up' });
      fixture.state.mayAsk = true;
      fixture.tracer.forget();
      fixture.tracer.unwatch('b');
      await fixture.quiet();
      expect(trace()?.circumstance).toBe('not-looked-up');
    },
  );

  it('tells when the limit ends, sends nothing before, and is asked after', async () => {
    const commit = history.repository.head();
    const { repository, wt } = history;
    repository.run(['config', 'remote.origin.url', 'https://github.com/o/r']);
    repository.run(['update-ref', 'refs/remotes/origin/main', commit]);
    const fixture = tracerFixture({ say: () => limited({ retryAfter: 90 }) });
    const trace = () => fixture.tracer.get(wt, commit);
    fixture.tracer.watch('a', wt, [commit]);
    const limit = { circumstance: 'unreachable', limitedUntil: NOW + 90 };
    await expect.poll(trace).toMatchObject(limit);
    fixture.state.say = () => ({ pulls: [merged(12)] });
    await fixture.quiet();
    fixture.tracer.ask(wt, commit);
    expect(trace()?.limitedUntil).toBeUndefined();
    await expect.poll(trace).toMatchObject(limit);
    expect(fixture.asked).toHaveLength(1);
    fixture.state.now += 90;
    fixture.tracer.watch('a', wt, [commit]);
    await expect.poll(() => trace()?.number).toBe(12);
    expect(trace()?.limitedUntil).toBeUndefined();
  });
});
