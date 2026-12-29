// filid:contract AC-pr-trace-listed-authors
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Sha } from '#core/tools/git';
import { authorList, pictureOf } from './helpers/authorList';

describe('the authors whom a view lists', () => {
  let here: ReturnType<typeof authorList>;
  beforeEach(() => (here = authorList()));
  afterEach(() => here.on.history.dispose());

  it('are asked for by one request with one commit of each', async () => {
    const { all, asked, list, pictures, quiet, requests } = here.setUp(
      here.commit('abcabcab'),
    );
    list();
    await expect.poll(pictures).toEqual(all);
    await quiet();
    expect(requests).toEqual([3]);
    expect(asked).toHaveLength(3);
    // Going on to other lines of the same authors asks for nothing.
    list([]);
    list();
    await quiet();
    expect(requests).toEqual([3]);
  });

  it('are not asked for where the view shows no authors', async () => {
    const window = here.setUp(here.commit('abc'));
    const { ids, none, pictures, quiet, requests, state, tracer } = window;
    tracer.watch('rows', here.on.wt, [], { knownOnly: ids });
    await quiet();
    expect([pictures(), requests, state.mailReads]).toEqual([none, [], []]);
  });

  it('have the pictures of the store without a request, as of the numbers', async () => {
    const made = here.commit('abab');
    const former = here.setUp(made);
    former.list();
    await expect.poll(former.pictures).toEqual(former.all);
    await former.quiet();
    const next = here.setUp(made, { store: former.store });
    // Also when the user lets nothing be asked by itself.
    next.state.mayAsk = false;
    next.list();
    await expect.poll(next.pictures).toEqual(next.all);
    next.state.mayAsk = true;
    next.list([]);
    next.list();
    await next.quiet();
    expect(next.requests).toEqual([]);
  });

  it('are asked for also when the answers of all their commits were stored without one', async () => {
    const next = await here.withNumbers(here.commit('ab'));
    next.list();
    await expect.poll(next.pictures).toEqual(next.all);
    expect(next.requests).toEqual([2]);
    expect(next.traces()).toMatchObject([
      { number: 7, grade: 'confirmed' },
      { number: 7, grade: 'confirmed' },
    ]);
  });

  it('are asked for with the commit that is on the remote, and nobody who has none there', async () => {
    const pushed = here.commit('ab');
    const local = here.commitLocally('bac', ' local');
    const window = here.setUp([...local, ...pushed]);
    window.list();
    const [b, a, c] = [...'bac'].map(pictureOf);
    await expect.poll(window.pictures).toEqual([b, a, undefined, a, b]);
    expect(c).toBeDefined();
    await window.quiet();
    expect(window.asked.sort()).toEqual(
      pushed.map(({ id }) => `o ${id}`).sort(),
    );
  });

  it('are not asked for with a commit on no remote that the user once asked about', async () => {
    here.commit('a');
    const window = here.setUp(here.commitLocally('c'));
    const { ids, list, none, pictures, quiet, requests, state, tracer } =
      window;
    const { mails } = state;
    state.mails = undefined;
    tracer.ask(here.on.wt, ids[0] ?? '');
    await expect.poll(() => requests).toHaveLength(1);
    await quiet();
    state.mails = mails;
    list();
    await quiet();
    expect([pictures(), requests.length]).toEqual([none, 1]);
  });

  it('are not asked for with a commit on no remote whose pull request is stored', async () => {
    const next = await here.withNumbers(here.commit('ab'));
    here.on.setRef('origin/main', here.on.main);
    next.list();
    await next.quiet();
    expect(next.requests).toEqual([]);
    expect(next.traces()).toMatchObject([{ number: 7 }, { number: 7 }]);
  });

  it('are not asked for beside the lookup of a number of theirs, whether it is of a listed commit or not', async () => {
    const window = here.setUp(here.commit('aabbc'));
    const { all, authors, ids, list, pictures, quiet, tracer } = window;
    const [a = '', otherA = '', b = '', otherB = '', c = ''] = ids;
    window.hold();
    tracer.watch('line', here.on.wt, [a]);
    tracer.ask(here.on.wt, b);
    await expect.poll(authors).toMatch(/^(?:ab|ba)$/);
    list([otherA, otherB, c]);
    await expect.poll(() => window.asked).toHaveLength(3);
    await quiet();
    expect(authors().slice(2)).toBe('c');
    // Nor does a listed commit say that it is looked up.
    expect(tracer.get(here.on.wt, c)?.circumstance).toBe('not-looked-up');
    window.release();
    await expect.poll(pictures).toEqual(all);
    await quiet();
    expect(authors()).toHaveLength(3);
  });

  it('are not asked for beside a lookup that the user starts while their mail addresses are read', async () => {
    const window = here.setUp(here.commit('aab'));
    const { all, authors, ids, list, pictures, quiet, state, tracer } = window;
    const [listed = '', pressed = '', b = ''] = ids;
    state.mayAsk = false;
    list([listed]);
    await quiet();
    state.mayAsk = true;
    state.mailMs = 100;
    window.hold();
    list([listed, b]);
    tracer.ask(here.on.wt, pressed);
    await expect.poll(authors).toMatch(/^(?:ab|ba)$/);
    await quiet();
    window.release();
    await expect.poll(pictures).toEqual(all);
    await quiet();
    expect(authors()).toHaveLength(2);
  });

  it('are asked for once while the lines go by before the answer comes', async () => {
    const window = here.setUp(here.commit('aaaaaa'));
    window.hold();
    for (const id of window.ids) {
      window.list([id]);
      await window.quiet();
    }
    expect(window.requests).toEqual([1]);
    window.release();
    await expect.poll(window.pictures).toEqual(window.all);
    await window.quiet();
    expect(window.requests).toEqual([1]);
  });

  it('are asked for once for two worktrees, and both are told', async () => {
    const { repository } = here.on.history;
    const made = here.commit('ab');
    const root = repository.sibling('linked');
    repository.run(['worktree', 'add', '-q', '--detach', root]);
    const gitDir = repository
      .adopt('linked')
      .text(['rev-parse', '--absolute-git-dir']);
    const linked = { ...here.on.wt, root, gitDir };
    /** What the second one could show when it was told last. */
    let shown: unknown;
    const window = here.setUp(made, {
      onChange: (wt) => {
        shown = wt.gitDir === gitDir ? pictures() : shown;
      },
    });
    const pictures = () =>
      window.ids.map((id) => window.tracer.picture(linked, id));
    const [a = '', b = ''] = window.ids;
    const list = (view: string, wt: typeof linked, commit: Sha) =>
      window.tracer.watch(view, wt, [], {
        ...{ knownOnly: [commit], showsAuthors: true },
      });
    // The number that is looked up in the first one brings a picture that the second one waits for.
    window.hold();
    window.tracer.watch('line', here.on.wt, [a]);
    await expect.poll(() => window.requests).toEqual([1]);
    list('linked', linked, a);
    await window.quiet();
    window.release();
    await expect.poll(() => shown).toEqual([pictureOf('a'), undefined]);
    // Of an author whom both list only one asks.
    window.hold();
    list('column', here.on.wt, b);
    await expect.poll(() => window.requests).toEqual([1, 1]);
    list('linked', linked, b);
    await window.quiet();
    window.release();
    await expect.poll(() => shown).toEqual(window.all);
    await window.quiet();
    expect(window.requests).toEqual([1, 1]);
  });

  it('are asked for by nobody who turned them or the lookups off, also in the last moment', async () => {
    for (const change of [{ mails: undefined }, { mayAsk: false }]) {
      for (const isLate of [false, true]) {
        const window = here.setUp(here.commit('ab'));
        const { list, none, pictures, quiet, requests, state } = window;
        if (isLate) {
          // All is known of the commits but the pictures.
          state.mayAsk = false;
          list();
          await quiet();
          state.mayAsk = true;
          list();
        }
        Object.assign(state, change);
        if (!isLate) {
          list();
        }
        await quiet();
        expect([pictures(), requests]).toEqual([none, []]);
      }
    }
  });

  it('are asked for by no second request once the user has turned them off', async () => {
    // Made once: git starts slowly on Windows, and thirty commits for each round took half of the time a test has.
    const made = here.commit('abcdefghijklmnopqrstuvwxyz0123');
    for (const off of [{ mails: undefined }, { mayAsk: false }]) {
      const window = here.setUp(made);
      const { list, pictures, quiet, requests, state } = window;
      const { mails } = state;
      window.hold();
      list();
      await expect.poll(() => requests).toEqual([25]);
      Object.assign(state, off);
      window.release();
      await quiet();
      expect(requests).toEqual([25]);
      // Nothing failed, so nobody has to wait once they are turned on again.
      Object.assign(state, { mails, mayAsk: true });
      await window.lookAgain();
      await expect.poll(pictures).toEqual(window.all);
      expect(requests).toEqual([25, 5]);
    }
  });

  it('are asked for once their commits come to the remote, also when all numbers are stored', async () => {
    const made = here.commit('ab');
    const window = await here.withNumbers(made);
    here.on.setRef('origin/main', here.on.main);
    window.list();
    await window.quiet();
    expect(window.requests).toEqual([]);
    here.on.setRef('origin/main', made[1]?.id ?? '');
    await window.tracer.refsChanged(here.on.wt);
    await expect.poll(window.pictures).toEqual(window.all);
  });

  it('are dropped before their request leaves once no view shows them, and asked for when one does again', async () => {
    const window = here.setUp(here.commit('abc'));
    const { ids, list, pictures, quiet, requests, state, tracer } = window;
    const [a = '', b = '', c = ''] = ids;
    state.isQueued = true;
    list([a, b]);
    await quiet();
    // One of the two is still shown, so both are asked for.
    list([b]);
    await quiet();
    state.isQueued = false;
    await expect.poll(() => requests).toEqual([2]);
    await quiet();
    state.isQueued = true;
    list([c]);
    await quiet();
    tracer.unwatch('column');
    await quiet();
    state.isQueued = false;
    await quiet();
    expect(requests).toEqual([2]);
    list([c]);
    await expect.poll(pictures).toEqual(window.all);
    expect(requests).toEqual([2, 1]);
  });

  it('keep what a request brings whose view shows something else by then', async () => {
    const window = here.setUp(here.commit('ab'));
    window.hold();
    window.list();
    await expect.poll(() => window.requests).toEqual([2]);
    window.tracer.unwatch('column');
    window.release();
    await window.quiet();
    expect(window.signals[0]?.aborted).toBe(false);
    window.list();
    await expect.poll(window.pictures).toEqual(window.all);
    expect(window.requests).toEqual([2]);
  });

  it('are asked for no more once the window is closed, and once more after everything was forgotten', async () => {
    for (const end of ['dispose', 'forget'] as const) {
      const window = here.setUp(here.commit('ab'));
      const { quiet, requests, signals } = window;
      window.hold();
      window.list();
      await expect.poll(() => requests).toEqual([2]);
      window.tracer[end]();
      expect(signals[0]?.aborted).toBe(true);
      window.release();
      await quiet();
      const isForgotten = end === 'forget';
      expect(requests).toEqual(isForgotten ? [2, 2] : [2]);
      expect(window.pictures()).toEqual(isForgotten ? window.all : window.none);
    }
  });
});
