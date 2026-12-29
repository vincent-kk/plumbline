// filid:contract AC-pr-trace-pictures
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Sha } from '#core/tools/git';
import type { GithubFailure } from '#core/tools/github';
import {
  merged,
  open,
  tracerFixture,
  type Said,
} from './helpers/tracerFixture';
import { watchedCommit } from './helpers/watchedCommit';

const PICTURE = 'https://avatars.githubusercontent.com/u/12';
const NEWER = 'https://avatars.githubusercontent.com/u/2';
const OTHER = 'https://avatars.githubusercontent.com/u/3';

describe('the picture of the author of a commit', () => {
  let on: ReturnType<typeof watchedCommit>;
  /** A second commit, with the first one on the remote. */
  let other: Sha;
  beforeEach(() => {
    on = watchedCommit();
    other = on.history.commit('Other');
    on.setUrl('origin', 'o');
    on.setRef('origin/main', other);
  });
  afterEach(() => on.history.dispose());

  type Fixture = ReturnType<typeof tracerFixture>;
  /** Shows commits with the addresses of their authors, and waits for the answers. */
  const show = async (
    { state, tracer }: Fixture,
    authors: Readonly<Record<Sha, string>>,
  ) => {
    const commits = Object.keys(authors);
    state.mails = new Map([...(state.mails ?? []), ...Object.entries(authors)]);
    tracer.watch('a', on.wt, commits);
    await expect
      .poll(() =>
        commits.every((commit) => {
          const trace = tracer.get(on.wt, commit);
          return trace !== undefined && trace.circumstance !== 'looking-up';
        }),
      )
      .toBe(true);
  };
  const saying = (pictures: Readonly<Record<Sha, string>>) => (commit: Sha) => {
    const authorPicture = pictures[commit];
    return { pulls: [merged(7)], ...(authorPicture && { authorPicture }) };
  };

  it('is the one GitHub gave for the commit, and sends no request more', async () => {
    const fixture = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    expect(fixture.tracer.picture(on.wt, on.commit)).toBeUndefined();
    await show(fixture, { [on.commit]: 'a@x.invalid', [other]: 'b@x.invalid' });
    expect(fixture.tracer.picture(on.wt, on.commit)).toBe(PICTURE);
    expect(fixture.tracer.picture(on.wt, other)).toBeUndefined();
    expect(fixture.asked).toHaveLength(2);
  });

  it('is also that of another commit of the same author', async () => {
    const fixture = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    await show(fixture, { [on.commit]: 'A@x.invalid', [other]: 'a@X.invalid' });
    expect(fixture.tracer.picture(on.wt, other)).toBe(PICTURE);
    // The user may turn the pictures on when the answers are there.
    const later = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    later.tracer.watch('a', on.wt, [on.commit, other]);
    await expect
      .poll(() => later.tracer.picture(on.wt, on.commit))
      .toBe(PICTURE);
    await later.quiet();
    expect(later.tracer.picture(on.wt, other)).toBeUndefined();
    expect(later.state.mailReads).toEqual([]);
    const { changes } = later.state;
    await show(later, { [on.commit]: 'a@x.invalid', [other]: 'a@x.invalid' });
    await expect.poll(() => later.tracer.picture(on.wt, other)).toBe(PICTURE);
    expect(later.state.changes).toBeGreaterThan(changes);
    expect(later.asked).toHaveLength(2);
  });

  it("is that of the author's no-reply address before that of another commit", async () => {
    const email = '2+a@users.noreply.github.com';
    const fixture = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    await show(fixture, { [on.commit]: email, [other]: email });
    expect(fixture.tracer.picture(on.wt, on.commit)).toBe(PICTURE);
    expect(fixture.tracer.picture(on.wt, other)).toBe(NEWER);
  });

  it('is known by the author for a commit on no remote, beside one on github.com', async () => {
    const local = on.history.commit('Local');
    const next = on.history.commit('Next');
    const fixture = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    await show(fixture, {
      [on.commit]: 'a@x.invalid',
      [local]: 'a@x.invalid',
      [next]: '2+a@users.noreply.github.com',
    });
    expect(fixture.tracer.get(on.wt, local)?.circumstance).toBe(
      'not-on-remote',
    );
    expect(fixture.tracer.picture(on.wt, local)).toBe(PICTURE);
    expect(fixture.tracer.picture(on.wt, next)).toBe(NEWER);
    expect(fixture.asked).toEqual([`o ${on.commit}`]);
  });

  it.each(['https://gitlab.com/o/r', 'https://ghe.example/o/r'])(
    'is none for a commit on no remote beside %s only',
    async (url) => {
      const { repository } = on.history;
      repository.run(['config', 'remote.origin.url', url]);
      const local = on.history.commit('Local');
      const hosts = { enterpriseHosts: ['ghe.example'], sshHostAliases: {} };
      const fixture = tracerFixture({ hosts });
      await show(fixture, { [local]: '2+a@users.noreply.github.com' });
      expect(fixture.tracer.picture(on.wt, local)).toBeUndefined();
    },
  );

  it('stays known by the author when the branch of the commit is gone', async () => {
    const fixture = tracerFixture({ say: () => ({ pulls: [open(7)] }) });
    const email = '2+a@users.noreply.github.com';
    await show(fixture, { [on.commit]: email });
    on.setRef('origin/main', on.main);
    fixture.state.say = () => ({ pulls: [] });
    await on.refsChanged(fixture);
    expect(on.trace(fixture)?.circumstance).toBe('not-on-remote');
    expect(fixture.tracer.picture(on.wt, on.commit)).toBe(NEWER);
  });

  it('is asked for with a commit that is alone, as long as the author has none', async () => {
    const fixture = tracerFixture({
      say: saying({ [on.commit]: PICTURE, [other]: PICTURE }),
    });
    await show(fixture, { [on.commit]: 'a@x.invalid' });
    expect(fixture.tracer.picture(on.wt, on.commit)).toBe(PICTURE);
    await show(fixture, { [other]: 'a@x.invalid' });
    expect(fixture.tracer.picture(on.wt, other)).toBe(PICTURE);
    expect(fixture.requests).toEqual([1, 'rest']);
  });

  it.each<[string, (commit: Sha) => Said | undefined]>([
    ['GitHub gave none', () => ({ pulls: [merged(7)] })],
    ['the request failed', () => ({ kind: 'failed', reason: 'status-502' })],
  ])('is asked for once in a window when %s', async (_, say) => {
    const fixture = tracerFixture({ say });
    await show(fixture, { [on.commit]: 'a@x.invalid' });
    fixture.state.now += 60;
    await show(fixture, { [other]: 'a@x.invalid' });
    expect(fixture.requests.slice(0, 2)).toEqual([1, 'rest']);
  });

  it('is asked for again when the number in the title could not be looked up', async () => {
    const titled = on.history.commit('Work (#7)');
    on.setRef('origin/main', titled);
    const fixture = tracerFixture({
      say: () => ({ authorPicture: PICTURE }),
    });
    fixture.state.sayNumbers = () => ({ kind: 'failed', reason: 'x' });
    await show(fixture, { [titled]: 'a@x.invalid' });
    await fixture.quiet();
    fixture.state.now += 60;
    await show(fixture, { [titled]: 'a@x.invalid' });
    await fixture.quiet();
    expect(fixture.requests).toEqual([1, 1]);
  });

  it('is asked for again after a request that was ended, met a limit or named no commit', async () => {
    const fixture = tracerFixture({ say: () => ({ known: false }) });
    await show(fixture, { [on.commit]: 'a@x.invalid' });
    fixture.state.say = () => ({ kind: 'rate-limited', retryAfter: 1 });
    await show(fixture, { [other]: 'a@x.invalid' });
    await fixture.quiet();
    fixture.state.now += 1;
    fixture.state.say = saying({ [other]: PICTURE });
    await show(fixture, { [other]: 'a@x.invalid' });
    await expect.poll(() => fixture.requests.length).toBeGreaterThan(2);
    expect(fixture.requests.slice(0, 3)).toEqual([1, 1, 1]);
    fixture.tracer.dispose();
  });

  it('is asked for another way than one that failed, also after two in a row', async () => {
    const failed = { kind: 'failed', reason: 'ECONNRESET' } as const;
    const fixture = tracerFixture({ say: () => failed });
    await show(fixture, { [on.commit]: 'a@x.invalid' });
    await show(fixture, { [other]: 'b@x.invalid' });
    await fixture.quiet();
    fixture.state.now += 60;
    await show(fixture, { [other]: 'b@x.invalid' });
    expect(fixture.requests).toEqual([1, 1, 'rest']);
  });

  it('is asked for again once a request that failed was forgotten', async () => {
    const failed = { kind: 'failed', reason: 'status-502' } as const;
    const fixture = tracerFixture({ say: () => failed });
    await show(fixture, { [on.commit]: 'a@x.invalid' });
    await fixture.quiet();
    fixture.tracer.forget();
    await expect.poll(() => fixture.requests).toEqual([1, 'rest', 1, 'rest']);
  });

  it('is found for the first commit of a view that says nothing of its author, and for the views after it', async () => {
    const fixture = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    fixture.state.mails = new Map([[on.commit, 'a@x.invalid']]);
    fixture.tracer.watch('details of the graph', on.wt, [on.commit]);
    await expect
      .poll(() => fixture.tracer.picture(on.wt, on.commit))
      .toBe(PICTURE);
    fixture.tracer.unwatch('details of the graph');
    fixture.tracer.watch('hover', on.wt, [on.commit]);
    await fixture.quiet();
    expect(fixture.tracer.picture(on.wt, on.commit)).toBe(PICTURE);
    expect(fixture.requests).toEqual([1]);
    // Both views want it, and so does the lookup.
    expect(fixture.state.mailReads).toEqual([[on.commit]]);
  });

  it('is there in the next window for another commit of the author, before GitHub was asked', async () => {
    const first = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    await show(first, { [on.commit]: 'a@x.invalid' });
    await first.quiet();
    const next = tracerFixture({ store: first.store });
    next.hold();
    next.state.mails = new Map([[other, 'A@x.invalid']]);
    next.tracer.watch('details of the graph', on.wt, [other]);
    await expect.poll(() => next.tracer.picture(on.wt, other)).toBe(PICTURE);
    await expect.poll(() => next.requests).toEqual(['rest']);
    next.release();
  });

  it('is found for a commit whose stored answer without one was listed before', async () => {
    // As it was stored while nobody knew the author.
    const former = tracerFixture({ say: () => ({ pulls: [merged(7)] }) });
    former.tracer.watch('rows', on.wt, [on.commit]);
    await expect
      .poll(async () => (await former.store.stats()).entries)
      .toBeGreaterThan(0);
    await former.quiet();
    const say = saying({ [other]: PICTURE });
    const seen = tracerFixture({ say, store: former.store });
    await show(seen, { [other]: 'a@x.invalid' });
    await seen.quiet();
    const next = tracerFixture({ store: former.store });
    next.state.mails = new Map([[on.commit, 'a@x.invalid']]);
    next.tracer.watch('rows', on.wt, [], { knownOnly: [on.commit] });
    await expect.poll(() => next.tracer.get(on.wt, on.commit)?.number).toBe(7);
    await next.quiet();
    expect(next.state.mailReads).toEqual([]);
    next.tracer.watch('details', on.wt, [on.commit]);
    await expect
      .poll(() => next.tracer.picture(on.wt, on.commit))
      .toBe(PICTURE);
    expect(next.requests).toEqual([]);
  });

  it('is not asked for in the next window for a day when GitHub had none', async () => {
    const first = tracerFixture({ say: () => ({ pulls: [open(7)] }) });
    await show(first, { [on.commit]: 'a@x.invalid' });
    await first.quiet();
    expect(first.requests).toEqual([1]);
    const inWindow = async (after: number) => {
      // The answer about an open one is not stored, so each window asks.
      const say = () => ({ pulls: [open(7)] });
      const next = tracerFixture({ say, store: first.store });
      next.state.now += after;
      await show(next, { [other]: 'a@x.invalid' });
      return next.requests;
    };
    expect(await inWindow(86_399)).toEqual(['rest']);
    expect(await inWindow(86_400)).toEqual([1]);
  });

  it('is neither looked for nor asked for while the user wants none', async () => {
    const fixture = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    const { get } = fixture.store;
    const keys: string[] = [];
    fixture.store.get = async (namespace, key) => {
      keys.push(Buffer.from(key).toString('latin1'));
      return get(namespace, key);
    };
    fixture.tracer.watch('a', on.wt, [on.commit]);
    await expect.poll(() => fixture.requests).toEqual(['rest']);
    await fixture.quiet();
    expect(keys.some((key) => key.startsWith('plumbline-picture'))).toBe(false);
  });

  it('is not asked for any more once the user turned the pictures off', async () => {
    const say = () => ({ pulls: [open(7)] });
    const fixture = tracerFixture({ say });
    const { state, tracer } = fixture;
    state.mails = new Map([[on.commit, 'a@x.invalid']]);
    // The addresses are known, and nothing was asked yet.
    state.mayAsk = false;
    tracer.watch('a', on.wt, [on.commit]);
    await fixture.quiet();
    expect(state.mailReads).toHaveLength(1);
    state.mails = undefined;
    state.mayAsk = true;
    tracer.watch('a', on.wt, [on.commit]);
    await expect.poll(() => fixture.requests).toEqual(['rest']);
  });

  it('is asked for also when it takes long to find out who the author is, which is done once', async () => {
    const fixture = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    fixture.state.mailMs = 1000;
    await show(fixture, { [on.commit]: 'a@x.invalid' });
    expect(fixture.requests).toEqual([1]);
    expect(fixture.state.mailReads).toEqual([[on.commit]]);
  });

  it('is there from the store for a commit that nobody is asked about', async () => {
    const first = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    await show(first, { [on.commit]: 'a@x.invalid' });
    await first.quiet();
    const local = on.history.commit('Local');
    const next = tracerFixture({ store: first.store });
    next.state.mails = new Map([[local, 'a@x.invalid']]);
    next.tracer.watch('a', on.wt, [local]);
    await expect.poll(() => next.tracer.picture(on.wt, local)).toBe(PICTURE);
    expect(next.requests).toEqual([]);
  });

  it('is found in a window that looked before the store could answer, a minute later, and not looked for until then', async () => {
    const first = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    await show(first, { [on.commit]: 'a@x.invalid' });
    await first.quiet();
    const local = on.history.commit('Local');
    const { get } = first.store;
    const stored = { isReady: false, looks: 0 };
    first.store.get = async (namespace, key) => {
      const isPicture = Buffer.from(key).includes('plumbline-picture');
      stored.looks += isPicture ? 1 : 0;
      return stored.isReady ? get(namespace, key) : undefined;
    };
    const next = tracerFixture({ store: first.store });
    const watch = async () => {
      next.tracer.watch('a', on.wt, [local]);
      await next.quiet();
    };
    next.state.mails = new Map([[local, 'a@x.invalid']]);
    await watch();
    stored.isReady = true;
    next.state.now += 59;
    await watch();
    expect(stored.looks).toBe(1);
    expect(next.tracer.picture(on.wt, local)).toBeUndefined();
    next.state.now += 1;
    await watch();
    expect(next.tracer.picture(on.wt, local)).toBe(PICTURE);
    next.state.now += 60;
    await watch();
    expect(stored.looks).toBe(2);
    expect(next.requests).toEqual([]);
  });

  it('is one of the author on that host alone', async () => {
    const first = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    await show(first, { [on.commit]: 'a@x.invalid' });
    await first.quiet();
    const url = 'https://ghe.example/o/r';
    on.history.repository.run(['config', 'remote.origin.url', url]);
    const hosts = { enterpriseHosts: ['ghe.example'], sshHostAliases: {} };
    const next = tracerFixture({ hosts, store: first.store });
    await show(next, { [other]: 'a@x.invalid' });
    await next.quiet();
    expect(next.tracer.picture(on.wt, other)).toBeUndefined();
  });

  /** Hears of every entry about a picture that is read or written. */
  const pictureEntries = ({ store }: Fixture) => {
    const { get, put } = store;
    const seen: string[] = [];
    const note = (what: string, key: Uint8Array) => {
      if (Buffer.from(key).toString().startsWith('plumbline-picture')) {
        seen.push(what);
      }
    };
    store.get = async (namespace, key) => {
      note('read', key);
      return get(namespace, key);
    };
    store.put = async (namespace, key, value) => {
      note('written', key);
      return put(namespace, key, value);
    };
    return seen;
  };

  it('is not replaced by "none" that GitHub says of another commit of the author', async () => {
    const local = on.history.commit('Local');
    const fixture = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    const { hold, release, requests, state, store, tracer } = fixture;
    state.mails = new Map([
      ...[on.commit, other].map((one) => [one, 'a@x.invalid'] as const),
    ]);
    const releaseFirst = hold();
    // Nobody knows the picture while both are asked about.
    tracer.watch('a', on.wt, [on.commit]);
    await expect.poll(() => requests).toEqual([1]);
    hold();
    tracer.watch('b', on.wt, [other]);
    await expect.poll(() => requests).toEqual([1, 1]);
    releaseFirst();
    await expect.poll(() => tracer.picture(on.wt, on.commit)).toBe(PICTURE);
    await fixture.quiet();
    release();
    await expect.poll(() => tracer.get(on.wt, other)?.number).toBe(7);
    await fixture.quiet();
    const next = tracerFixture({ store });
    next.state.mails = new Map([[local, 'a@x.invalid']]);
    next.tracer.watch('a', on.wt, [local]);
    await expect.poll(() => next.tracer.picture(on.wt, local)).toBe(PICTURE);
  });

  it.each<[string, GithubFailure]>([
    ['the sign-in is refused', { kind: 'auth-required' }],
    ['the server has an error', { kind: 'failed', reason: 'status-502' }],
  ])(
    'costs no number where only the way that tells it fails: %s',
    async (_, failure) => {
      const third = on.history.commit('Third');
      on.setRef('origin/main', third);
      const fixture = tracerFixture({ say: () => ({ pulls: [merged(7)] }) });
      const { requests, state, store, tracer } = fixture;
      state.graphqlFailure = failure;
      await show(fixture, { [on.commit]: 'a@x.invalid' });
      expect(tracer.get(on.wt, on.commit)).toMatchObject({ number: 7 });
      expect(requests).toEqual([1, 'rest']);
      // The repository is asked for no picture any more, whoever the author is.
      await show(fixture, { [other]: 'b@x.invalid' });
      await show(fixture, { [third]: 'c@x.invalid' });
      expect(tracer.get(on.wt, third)).toMatchObject({ number: 7 });
      expect(requests).toEqual([1, 'rest', 'rest', 'rest']);
      await fixture.quiet();
      // It was not said that there is none.
      const next = tracerFixture({ store });
      const fourth = on.history.commit('Fourth');
      on.setRef('origin/main', fourth);
      await show(next, { [fourth]: 'a@x.invalid' });
      expect(next.requests).toEqual([1]);
    },
  );

  it('tells why there is no number when the other way is refused too, and rests', async () => {
    const fixture = tracerFixture({
      say: () => ({ kind: 'auth-required' }),
    });
    fixture.state.graphqlFailure = { kind: 'failed', reason: 'status-502' };
    await show(fixture, { [on.commit]: 'a@x.invalid' });
    expect(fixture.tracer.get(on.wt, on.commit)?.circumstance).toBe(
      'auth-required',
    );
    await show(fixture, { [other]: 'a@x.invalid' });
    expect(fixture.requests).toEqual([1, 'rest']);
  });

  it('is asked for again once the user signed in, when both ways were refused before', async () => {
    const fixture = tracerFixture({ say: () => ({ kind: 'auth-required' }) });
    const { requests, state, tracer } = fixture;
    await show(fixture, { [on.commit]: 'a@x.invalid' });
    expect(requests).toEqual([1, 'rest']);
    // A sign-in in a terminal is told by nobody, so nothing is forgotten.
    state.say = saying({ [on.commit]: PICTURE });
    tracer.ask(on.wt, on.commit);
    await expect.poll(() => tracer.get(on.wt, on.commit)?.number).toBe(7);
    expect(tracer.picture(on.wt, on.commit)).toBe(PICTURE);
    expect(requests).toEqual([1, 'rest', 1]);
  });

  it('is stored when it came while the pictures were off, once they are on again', async () => {
    const fixture = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    const { hold, release, requests, state, tracer } = fixture;
    const seen = pictureEntries(fixture);
    const mails = new Map([[on.commit, 'a@x.invalid']]);
    state.mails = mails;
    hold();
    tracer.watch('a', on.wt, [on.commit]);
    await expect.poll(() => requests).toEqual([1]);
    state.mails = undefined;
    release();
    await expect.poll(() => tracer.get(on.wt, on.commit)?.number).toBe(7);
    await fixture.quiet();
    expect(seen).not.toContain('written');
    state.mails = mails;
    tracer.watch('a', on.wt, [on.commit]);
    await expect.poll(() => seen).toContain('written');
  });

  it.each<[string, GithubFailure]>([
    ['a limit', { kind: 'rate-limited', retryAfter: 60 }],
    ['a server that was not reached', { kind: 'failed', reason: 'ECONNRESET' }],
  ])('is asked for no other way after %s', async (_, failure) => {
    const fixture = tracerFixture();
    fixture.state.graphqlFailure = failure;
    await show(fixture, { [on.commit]: 'a@x.invalid' });
    await fixture.quiet();
    expect(fixture.requests).toEqual([1]);
    fixture.tracer.dispose();
  });

  it('is written once for an author in a window, also when commits name two and the references change', async () => {
    const say = (commit: Sha) => ({
      pulls: [open(7)],
      authorPicture: commit === other ? NEWER : PICTURE,
    });
    const fixture = tracerFixture({ say });
    const seen = pictureEntries(fixture);
    const authors = { [on.commit]: 'a@x.invalid', [other]: 'a@x.invalid' };
    await show(fixture, authors);
    await fixture.quiet();
    on.setRef('origin/new', other);
    await fixture.tracer.refsChanged(on.wt);
    await fixture.quiet();
    expect(seen).toEqual(['read', 'written']);
    fixture.tracer.forget();
    await fixture.quiet();
    expect(seen).toEqual(['read', 'written', 'read']);
    fixture.state.say = () => ({ pulls: [open(7)], authorPicture: OTHER });
    fixture.tracer.forget();
    await fixture.quiet();
    expect(seen.slice(3)).toEqual(['read', 'written']);
  });

  it.each<[string, (fixture: Fixture) => Promise<void>]>([
    [
      'while GitHub answers that there is none',
      async ({ hold, release, requests, state, tracer }) => {
        state.say = () => ({ pulls: [merged(7)] });
        hold();
        tracer.watch('a', on.wt, [on.commit]);
        await expect.poll(() => requests).toHaveLength(1);
        state.mails = undefined;
        release();
      },
    ],
    [
      'while GitHub answers',
      async ({ hold, release, requests, state, tracer }) => {
        hold();
        tracer.watch('a', on.wt, [on.commit]);
        await expect.poll(() => requests).toHaveLength(1);
        state.mails = undefined;
        release();
      },
    ],
    [
      'while the authors are read',
      async ({ state, tracer }) => {
        state.mailMs = 200;
        tracer.watch('a', on.wt, [on.commit]);
        await expect.poll(() => state.mailReads).toHaveLength(1);
        state.mails = undefined;
      },
    ],
  ])(
    'is neither read nor written once it was turned off %s',
    async (_, turnOff) => {
      const fixture = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
      fixture.state.mails = new Map([[on.commit, 'a@x.invalid']]);
      const seen = pictureEntries(fixture);
      await turnOff(fixture);
      const before = [...seen];
      await expect
        .poll(() => fixture.tracer.get(on.wt, on.commit)?.number)
        .toBe(7);
      await fixture.quiet();
      // As the change of the setting does.
      fixture.tracer.forget();
      await expect
        .poll(() => fixture.tracer.get(on.wt, on.commit)?.number)
        .toBe(7);
      await fixture.quiet();
      expect(seen).toEqual(before);
      expect(seen).not.toContain('written');
    },
  );

  it('is looked for again in the next window when GitHub gave none because of an error', async () => {
    const say = () => ({ pulls: [open(7)], isPictureRefused: true as const });
    const first = tracerFixture({ say });
    await show(first, { [on.commit]: 'a@x.invalid' });
    await show(first, { [other]: 'a@x.invalid' });
    await first.quiet();
    expect(first.requests).toEqual([1, 'rest']);
    const next = tracerFixture({ say, store: first.store });
    await show(next, { [other]: 'a@x.invalid' });
    expect(next.requests).toEqual([1]);
  });

  it.each([
    ['cut', (value: Uint8Array) => value.subarray(0, 9)],
    ['cut in the address', (value: Uint8Array) => value.subarray(0, -1)],
    [
      'of a server that is not that of the host',
      (value: Uint8Array) =>
        Buffer.from(
          Buffer.from(value).toString('latin1').replace('avatars.', 'evilsrv.'),
          'latin1',
        ),
    ],
    ['of another version', (value: Uint8Array) => value.with(4, 9)],
    ['of another form', (value: Uint8Array) => value.with(0, 0)],
  ])('is asked for when its entry is %s', async (_, damage) => {
    const first = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    const { put } = first.store;
    first.store.put = (namespace, key, value) => {
      const isPicture = Buffer.from(key).toString().includes('picture');
      return put(namespace, key, isPicture ? damage(value) : value);
    };
    await show(first, { [on.commit]: 'a@x.invalid' });
    await first.quiet();
    const next = tracerFixture({ store: first.store });
    await show(next, { [other]: 'a@x.invalid' });
    expect(next.requests).toEqual([1]);
  });

  it('is asked for with one commit of an author when an Enterprise host gets several', async () => {
    const url = 'https://ghe.example/o/r';
    on.history.repository.run(['config', 'remote.origin.url', url]);
    const hosts = { enterpriseHosts: ['ghe.example'], sshHostAliases: {} };
    const say = saying({ [on.commit]: PICTURE });
    const fixture = tracerFixture({ hosts, say });
    const local = on.history.commit('Local');
    await show(fixture, {
      [on.commit]: 'a@x.invalid',
      [other]: 'a@x.invalid',
      [local]: 'a@x.invalid',
    });
    expect(fixture.requests).toEqual([1, 'rest']);
    expect(fixture.tracer.picture(on.wt, other)).toBe(PICTURE);
    // Beside a commit on no remote only github.com counts.
    expect(fixture.tracer.picture(on.wt, local)).toBeUndefined();
  });

  it('is not asked for without an address, nor when the address names it', async () => {
    const fixture = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    await show(fixture, { [on.commit]: '' });
    await show(fixture, { [other]: '2+a@users.noreply.github.com' });
    expect(fixture.requests).toEqual(['rest', 'rest']);
  });

  it('is there in the next window, for a merged one and for none', async () => {
    const first = tracerFixture({
      say: (commit) => ({
        pulls: commit === other ? [] : [merged(7)],
        authorPicture: commit === other ? NEWER : PICTURE,
      }),
    });
    const authors = { [on.commit]: 'a@x.invalid', [other]: 'b@x.invalid' };
    await show(first, authors);
    await expect
      .poll(async () => (await first.store.stats()).entries)
      .toBeGreaterThanOrEqual(2);
    const next = tracerFixture({ store: first.store });
    await show(next, authors);
    expect(next.asked).toEqual([]);
    expect(next.tracer.picture(on.wt, on.commit)).toBe(PICTURE);
    expect(next.tracer.picture(on.wt, other)).toBe(NEWER);
  });

  it('leaves no address of an author in the store', async () => {
    const written: string[] = [];
    const fixture = tracerFixture({ say: saying({ [on.commit]: PICTURE }) });
    const { put } = fixture.store;
    fixture.store.put = async (namespace, key, value) => {
      written.push(
        Buffer.from(key).toString('latin1'),
        Buffer.from(value).toString('latin1'),
      );
      return put(namespace, key, value);
    };
    await show(fixture, { [on.commit]: 'secret@x.invalid', [other]: '' });
    await expect.poll(() => written.join()).toContain(PICTURE);
    expect(written.join()).not.toContain('secret');
  });

  it('stays while the references changed, and comes back from the store once everything was forgotten', async () => {
    const say = saying({ [on.commit]: PICTURE });
    const fixture = tracerFixture({
      say: (commit) => ({ ...say(commit), pulls: [open(7)] }),
    });
    const authors = { [on.commit]: 'a@x.invalid', [other]: 'a@x.invalid' };
    await show(fixture, authors);
    fixture.hold();
    on.setRef('origin/new', other);
    await fixture.tracer.refsChanged(on.wt);
    expect(fixture.tracer.picture(on.wt, on.commit)).toBe(PICTURE);
    fixture.tracer.forget();
    expect(fixture.tracer.picture(on.wt, on.commit)).toBeUndefined();
    // GitHub has not answered yet, and what is stored of the author is there once the remote is known again.
    await expect.poll(() => fixture.tracer.picture(on.wt, other)).toBe(PICTURE);
    fixture.release();
  });
});
