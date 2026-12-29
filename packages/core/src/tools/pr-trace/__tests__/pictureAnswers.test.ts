// filid:contract AC-pr-trace-picture-answers
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GithubFailure } from '#core/tools/github';
import { authorList, pictureOf } from './helpers/authorList';
import { merged } from './helpers/tracerFixture';

const LIMIT: GithubFailure = { kind: 'rate-limited', retryAfter: 1 };
const FAILED: GithubFailure = { kind: 'failed', reason: 'status-502' };
const NO_NETWORK: GithubFailure = { kind: 'failed', reason: 'ENOTFOUND' };
const NO_SIGN_IN: GithubFailure = { kind: 'auth-required' };

describe('what GitHub answers when it is asked for pictures alone', () => {
  let here: ReturnType<typeof authorList>;
  beforeEach(() => (here = authorList()));
  afterEach(() => here.on.history.dispose());

  it.each([
    ['has none, which is stored', {}, []],
    ['has one that was refused', { isPictureRefused: true as const }, [2]],
    ['is of a commit that is not known', { known: false }, [2]],
  ])(
    'an author who %s is asked for no more in the window',
    async (_, said, later) => {
      const made = here.commit('aab');
      const window = here.setUp(made, { say: () => said });
      window.list();
      await expect.poll(() => window.requests).toEqual([2]);
      await window.quiet();
      window.list(window.ids.slice(1, 2));
      await window.lookAgain();
      expect([window.pictures(), window.requests]).toEqual([window.none, [2]]);
      const next = here.setUp(made, { store: window.store });
      next.list();
      await next.quiet();
      expect(next.requests).toEqual(later);
    },
  );

  it.each([
    ['the network fails', NO_NETWORK],
    ['the server fails', FAILED],
    ['a sign-in is missing', NO_SIGN_IN],
  ])(
    'when %s, one author or several are asked for again five minutes later, not before',
    async (_, failure) => {
      for (const authors of ['a', 'ab']) {
        const window = here.setUp(here.commit(authors));
        const { all, pictures, requests, state } = window;
        state.graphqlFailure = failure;
        window.list();
        await expect.poll(() => requests).not.toEqual([]);
        await window.quiet();
        state.graphqlFailure = undefined;
        const before = requests.length;
        state.now += 299;
        await window.lookAgain();
        expect(requests).toHaveLength(before);
        // REST tells no picture.
        expect(requests).not.toContain('rest');
        state.now += 1;
        window.list([]);
        window.list();
        await expect.poll(pictures).toEqual(all);
        expect(requests).toHaveLength(before + 1);
      }
    },
  );

  it('a server that failed for the number of the line of the cursor does not keep the list without pictures', async () => {
    const window = here.setUp(here.commit('abc'));
    const { ids, list, pictures, quiet, state, tracer } = window;
    state.graphqlFailure = FAILED;
    tracer.watch('line', here.on.wt, ids.slice(0, 1));
    // REST tells it.
    await expect.poll(() => window.traces()[0]?.number).toBe(7);
    await quiet();
    state.graphqlFailure = undefined;
    list();
    await expect.poll(pictures).toEqual(window.all);
  });

  it('a failure does not keep the line of the cursor from bringing a picture, nor its failure the list', async () => {
    const window = here.setUp(here.commit('ab'));
    const { ids, list, pictures, quiet, requests, state } = window;
    state.graphqlFailure = NO_NETWORK;
    list();
    await expect.poll(() => requests).not.toEqual([]);
    await quiet();
    state.graphqlFailure = undefined;
    list(ids, ids.slice(0, 1));
    await expect.poll(pictures).toEqual([pictureOf('a'), undefined]);
    // The other way round, with the author whose number fails.
    state.graphqlFailure = NO_NETWORK;
    list(ids, ids.slice(1));
    await expect
      .poll(() => window.traces()[1]?.circumstance)
      .toBe('unreachable');
    await quiet();
    state.graphqlFailure = undefined;
    state.now += 300;
    list();
    await expect.poll(pictures).toEqual(window.all);
  });

  it('a failure counts also when the list was left before it came', async () => {
    const window = here.setUp(here.commit('abcd'));
    const { list, quiet, release, requests, state } = window;
    state.graphqlFailure = NO_NETWORK;
    window.hold();
    list();
    await expect.poll(() => requests).toEqual([4]);
    list([]);
    release();
    await quiet();
    await window.lookAgain();
    expect(requests).toEqual([4]);
  });

  it('leaves the number and the state of every commit as they were', async () => {
    const made = here.commit('ab', ' (#8)');
    for (const said of [{}, { known: false }, { pulls: [merged(9)] }]) {
      const next = await here.withNumbers(made, { say: () => said });
      next.list();
      await expect.poll(() => next.requests).toEqual([2]);
      await next.quiet();
      expect(next.traces()).toMatchObject([
        { number: 7, grade: 'confirmed' },
        { number: 7, grade: 'confirmed' },
      ]);
    }
    for (const failure of [undefined, LIMIT, NO_NETWORK, NO_SIGN_IN]) {
      const window = here.setUp(made);
      window.state.graphqlFailure = failure;
      window.list();
      await expect.poll(() => window.requests).not.toEqual([]);
      await window.quiet();
      // So long as a limit lasts it is told; nothing of it stays.
      window.state.now += 1;
      const told = window.traces().map((trace) => trace?.circumstance);
      expect(told).toEqual(['not-looked-up', 'not-looked-up']);
      expect(window.traces().map((trace) => trace?.number)).toEqual([
        undefined,
        undefined,
      ]);
      expect(window.askedNumbers).toEqual([]);
      window.tracer.dispose();
    }
  });

  it('does not make the user wait who asks for the number meanwhile', async () => {
    const window = here.setUp(here.commit('abc'));
    const { ids, requests, state, tracer } = window;
    const [first = ''] = ids;
    state.graphqlFailure = NO_SIGN_IN;
    const answerPictures = window.hold();
    window.list();
    await expect.poll(() => requests).toEqual([3]);
    window.release();
    const later = window.hold();
    expect(later).not.toBe(answerPictures);
    tracer.ask(here.on.wt, first);
    await expect.poll(() => requests).toEqual([3, 1]);
    window.release();
    await expect.poll(() => tracer.get(here.on.wt, first)?.number).toBe(7);
  });

  it('does not count among the failures of the numbers', async () => {
    const window = here.setUp(here.commit('abc'));
    const { ids, list, quiet, requests, state, tracer } = window;
    state.graphqlFailure = NO_NETWORK;
    list();
    await expect.poll(() => requests).not.toEqual([]);
    await quiet();
    const [first = '', second = ''] = ids;
    // One commit that fails by itself says nothing of the others.
    tracer.watch('line', here.on.wt, [first]);
    await expect
      .poll(() => window.traces()[0]?.circumstance)
      .toBe('unreachable');
    await quiet();
    state.graphqlFailure = undefined;
    tracer.watch('line', here.on.wt, [second]);
    await expect.poll(() => tracer.get(here.on.wt, second)?.number).toBe(7);
  });
});
