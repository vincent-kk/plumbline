// filid:contract AC-pr-trace-open-search
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { testRunner } from '#core/__tests__/helpers/countingRunner';
import type { CacheStore } from '#core/tools/cache-store';
import type { GitRunner, Sha } from '#core/tools/git';
import { writeEntry } from '../lib/entry/writeEntry';
import { historyFixture, UPSTREAM } from './helpers/historyFixture';
import { merged, NOW, open, tracerFixture } from './helpers/tracerFixture';

type Fixture = ReturnType<typeof tracerFixture>;

describe('a search for the second number that did not end', () => {
  let history: ReturnType<typeof historyFixture>;
  let inner: Sha;
  /** Has a commit come in by a merge with this title. */
  const mergeInner = (title: string) => {
    history.on('side', 'HEAD');
    inner = history.commit('Inner');
    history.on('main');
    history.merge('side', title);
    const url = 'https://github.com/o/r.git';
    history.repository.run(['config', 'remote.origin.url', url]);
    history.repository.run(['update-ref', 'refs/remotes/origin/main', 'HEAD']);
  };
  beforeEach(() => (history = historyFixture()));
  afterEach(() => history.dispose());

  /** A window; `search` says what becomes of the searches that it begins. */
  const windowOf = (
    options: Parameters<typeof tracerFixture>[0] = {},
    search: 'runs' | 'hangs' | 'fails' = 'runs',
  ) => {
    const state = { search };
    const base = testRunner();
    const runner: GitRunner = {
      ...base,
      run: async (wt, args, given) => {
        if (args.includes('--ancestry-path') && state.search !== 'runs') {
          if (state.search === 'hangs') {
            await new Promise((done) =>
              given?.signal?.addEventListener('abort', done),
            );
          }
          return { ok: false, error: { kind: 'killed', signal: 'SIGKILL' } };
        }
        return base.run(wt, args, given);
      },
    };
    const circumstances = new Set<string | undefined>();
    const fixture = tracerFixture({
      say: () => ({ pulls: [merged(12)] }),
      ...options,
      runner,
      onChange: () => circumstances.add(trace(fixture)?.circumstance),
    });
    return { ...fixture, search: state, circumstances };
  };
  const trace = ({ tracer }: Pick<Fixture, 'tracer'>) =>
    tracer.get(history.wt, inner);
  const show = ({ tracer }: Pick<Fixture, 'tracer'>) =>
    tracer.watch('a', history.wt, [inner]);
  const searches = ({ calls }: Pick<Fixture, 'calls'>) =>
    calls.filter((call) => call.includes('--ancestry-path')).length;
  /** Shows the commit in a window that is closed before its search ends. */
  const closedEarly = async (say?: Fixture['state']['say']) => {
    const first = windowOf(say && { say }, 'hangs');
    show(first);
    await expect.poll(() => searches(first)).toBe(1);
    await expect.poll(() => trace(first)?.grade).toBeDefined();
    await expect.poll(() => trace(first)?.circumstance).not.toBe('looking-up');
    expect(trace(first)?.localNumber).toBeUndefined();
    first.tracer.dispose();
    await first.quiet();
    return first.store;
  };
  /** Shows the commit in a later window until that is done. */
  const later = async (store: CacheStore) => {
    const next = windowOf({ store });
    show(next);
    await expect.poll(() => trace(next)?.grade).toBeDefined();
    await next.quiet();
    return next;
  };

  it.each([
    ['a merged pull request', undefined, { grade: 'confirmed', number: 12 }],
    ['none', () => undefined, { grade: 'none' }],
  ])(
    'goes on in the next window beside %s, without a request',
    async (_, say, said) => {
      mergeInner('Merge pull request #9 from o/side');
      const store = await closedEarly(say);
      const second = await later(store);
      expect(trace(second)).toMatchObject({ ...said, localNumber: 9 });
      expect(second.asked).toEqual([]);
      const third = await later(store);
      expect(trace(third)).toMatchObject({ ...said, localNumber: 9 });
      expect([searches(second), searches(third)]).toEqual([1, 0]);
    },
  );

  it('does not come again once it ended without a number', async () => {
    mergeInner('Bring it in');
    const store = await closedEarly();
    const second = await later(store);
    const third = await later(store);
    expect([searches(second), searches(third)]).toEqual([1, 0]);
    expect(trace(third)).toMatchObject({ grade: 'confirmed', number: 12 });
    expect(trace(third)?.localNumber).toBeUndefined();
  });

  it('goes on in the same window after the references changed', async () => {
    mergeInner('Merge pull request #9 from o/side');
    const pulls = [merged(12), open(13)];
    const fixture = windowOf({ say: () => ({ pulls }) }, 'hangs');
    show(fixture);
    await expect.poll(() => searches(fixture)).toBe(1);
    await expect.poll(() => trace(fixture)?.number).toBe(12);
    const told = trace(fixture);
    fixture.search.search = 'runs';
    fixture.circumstances.clear();
    history.repository.run(['update-ref', 'refs/remotes/origin/new', 'HEAD']);
    await fixture.tracer.refsChanged(history.wt);
    await expect.poll(() => trace(fixture)?.localNumber).toBe(9);
    await fixture.quiet();
    expect(trace(fixture)).toEqual({ ...told, localNumber: 9 });
    expect([...fixture.circumstances]).toEqual([undefined]);
    expect(fixture.asked).toHaveLength(1);
  });

  it('shows nothing of a failure, and is made again a minute later', async () => {
    mergeInner('Merge pull request #9 from o/side');
    const store = await closedEarly();
    const second = windowOf({ store }, 'fails');
    show(second);
    await expect.poll(() => searches(second)).toBe(1);
    await second.quiet();
    expect(trace(second)).toMatchObject({ grade: 'confirmed', number: 12 });
    expect(trace(second)?.circumstance).toBeUndefined();
    show(second);
    await second.quiet();
    expect(searches(second)).toBe(1);
    second.search.search = 'runs';
    second.state.now += 60;
    show(second);
    await expect.poll(() => trace(second)?.localNumber).toBe(9);
    expect(second.asked).toEqual([]);
  });

  it('is over once another window has ended it, and costs nothing more', async () => {
    mergeInner('Merge pull request #9 from o/side');
    const first = windowOf({}, 'fails');
    show(first);
    await expect.poll(() => trace(first)?.number).toBe(12);
    await first.quiet();
    await writeEntry(first.store, UPSTREAM, inner, {
      ...{ kind: 'local', answer: { number: 9 } },
      reference: 'refs/remotes/origin/main',
    });
    first.state.now += 61;
    show(first);
    await expect.poll(() => trace(first)?.localNumber).toBe(9);
    await first.quiet();
    const looks = vi.spyOn(first.store, 'get');
    first.circumstances.clear();
    first.state.now += 61;
    show(first);
    await first.quiet();
    expect(looks).not.toHaveBeenCalled();
    expect([...first.circumstances]).toEqual([]);
  });

  it('is not begun for an answer that says nothing of it, as of a version before', async () => {
    mergeInner('Merge pull request #9 from o/side');
    const { store } = tracerFixture();
    const { repository, number, mergedAt } = merged(12);
    await writeEntry(store, UPSTREAM, inner, {
      ...{ kind: 'github', askedAt: NOW, pulls: [merged(12)] },
      choice: { kind: 'merged', number, mergedAt, repository, certain: true },
    });
    const next = await later(store);
    expect(trace(next)).toMatchObject({ grade: 'confirmed', number: 12 });
    expect(searches(next)).toBe(0);
  });
});
