// filid:contract AC-graph-host-pulls
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROW_FLAG } from '@apps/graph/data';
import { fakePullRequests } from '@tools/pull-words/__tests__/helpers/fakePullRequests';
import type { PullTrace } from '@tools/pr-trace';
import { createHeldGraph } from '../lib/graph/createHeldGraph';
import { createRowPulls } from '../lib/rows/createRowPulls';
import type { HostMessage } from '../types/hostMessage';
import { idOf, piecesOf, type Row } from './helpers/piecesOf';

const WORKTREE = {
  ...{ root: '/r', gitDir: '/r/.git', commonDir: '/r/.git' },
  partialClone: false,
};
const merged = (number: number): PullTrace => ({
  ...{ isStored: true, grade: 'confirmed', number },
  pulls: [
    {
      ...{ number, url: 'https://x.invalid', title: `PR ${number}` },
      state: 'merged',
    },
  ],
});

describe('the pull requests of the rows', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const setUp = (view = { hasColumn: true }) => {
    const fake = fakePullRequests();
    const said: HostMessage[] = [];
    const pulls = createRowPulls(
      ...([fake.pullRequests, WORKTREE, 'page'] as const),
      (message) => said.push(message),
      () => view.hasColumn,
    );
    const graphOf = (count: number) => {
      const graph = createHeldGraph(count);
      const rows = Array.from({ length: 100 }, (_, at): Row => {
        return [at, [], at === 1 ? ROW_FLAG.stash : 0];
      });
      piecesOf(rows, 40).forEach(graph.add);
      return graph;
    };
    /** Tells of a change, and lets what it starts be done. */
    const changed = (wt = WORKTREE) => {
      fake.changed(wt);
      vi.advanceTimersByTime(1);
    };
    return {
      ...{ fake, pulls, graphOf, changed },
      graph: graphOf(3),
      /** What was told since the last time. */
      heard: () => said.splice(0),
      /** The numbers of the commits that each watch asks GitHub about, since the last time. */
      asked: () =>
        fake.calls
          .splice(0)
          .map(([name, , ...ids]) =>
            name === 'watch'
              ? ids.map((id) => Number(String(id).slice(8)))
              : name,
          ),
      answer: (commits: readonly number[]) => {
        commits.forEach((one) => fake.traces.set(idOf(one), merged(one)));
        changed();
      },
    };
  };
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, at) => from + at);

  it('are told at once as far as they are known, and looked up once the rows rest', () => {
    const { fake, pulls, graph, heard, asked } = setUp();
    fake.traces.set(idOf(2), merged(2));
    pulls.show({ graph, first: 0, last: 5 });
    expect(heard()).toEqual([
      {
        ...{ kind: 'pulls', graph: 3 },
        pulls: [
          {
            row: 2,
            number: 2,
            title: 'PR 2',
            state: 'merged',
          },
        ],
      },
    ]);
    vi.advanceTimersByTime(200);
    pulls.show({ graph, first: 3, last: 8 });
    vi.advanceTimersByTime(299);
    expect(asked()).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(asked()).toEqual([[3, 4, 5, 6, 7, 8]]);
    expect(heard()).toEqual([]);
  });

  it('are looked up a few at a time, and stored answers are read for the others', () => {
    const { fake, pulls, graph, heard, asked, answer } = setUp();
    pulls.show({ graph, first: 0, last: 60 });
    vi.advanceTimersByTime(300);
    // The entry of the stash is no commit of a pull request.
    expect(asked()).toEqual([[0, ...range(2, 25)]]);
    expect(fake.knownOnly.get('page')).toEqual(
      range(26, 60).map((at) => idOf(at)),
    );
    answer([0, 2, 50]);
    // The next ones wait for all of these, or each answer would cost a request.
    expect(asked()).toEqual([]);
    expect(heard()).toMatchObject([
      { pulls: [{ row: 0 }, { row: 2 }, { row: 50 }] },
    ]);
    // Nothing is another, so nothing is said.
    answer([]);
    expect([asked(), heard()]).toEqual([[], []]);
    answer(range(3, 25));
    expect(asked()).toEqual([[...range(26, 49), 51]]);
    answer(range(26, 60));
    expect(asked()).toEqual([[]]);
  });

  it('wait for the end of a scroll, whatever is answered meanwhile', () => {
    const { pulls, graph, asked, answer } = setUp();
    pulls.show({ graph, first: 2, last: 3 });
    vi.advanceTimersByTime(100);
    answer([90]);
    expect(asked()).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(asked()).toEqual([[2, 3]]);
    pulls.show({ graph, first: 7, last: 8 });
    answer([91]);
    expect(asked()).toEqual([]);
    // Those that are off the screen are waited for no longer.
    vi.advanceTimersByTime(300);
    expect(asked()).toEqual([[7, 8]]);
  });

  it('are asked for again when GitHub could not answer, after those that nobody asked about', () => {
    const { fake, pulls, graph, asked, answer, changed } = setUp();
    const local = { isStored: false, grade: 'unconfirmed', number: 7 } as const;
    const say = (at: number, trace: PullTrace) =>
      fake.traces.set(idOf(at), trace);
    // Numbers of the titles alone are no answers of GitHub, but these two are.
    say(9, { ...local, circumstance: 'not-looked-up' });
    say(10, local);
    say(11, { isStored: false, grade: 'none', circumstance: 'unreachable' });
    pulls.show({ graph, first: 2, last: 40 });
    vi.advanceTimersByTime(300);
    expect(asked()).toEqual([[...range(2, 9), ...range(12, 28)]]);
    say(3, { ...local, circumstance: 'unreachable' });
    say(4, { isStored: false, circumstance: 'auth-required' });
    // git failed before anybody could be asked.
    say(5, { isStored: false });
    say(6, { isStored: false, circumstance: 'looking-up' });
    answer([2, ...range(7, 28)]);
    expect(asked()).toEqual([]);
    answer([6]);
    expect(asked()).toEqual([[...range(29, 40), 3, 4, 5]]);
    answer(range(29, 40));
    // They stay asked for, so that the tracer tries them again when a limit ends.
    expect(asked()).toEqual([[3, 4, 5]]);
    changed();
    expect(asked()).toEqual([]);
    pulls.show({ graph, first: 2, last: 40 });
    vi.advanceTimersByTime(300);
    expect(asked()).toEqual([[3, 4, 5]]);
  });

  it('are gathered from many changes', () => {
    const { fake, pulls, graph, heard, asked, changed } = setUp();
    const get = vi.spyOn(fake.pullRequests, 'get');
    pulls.show({ graph, first: 2, last: 30 });
    vi.advanceTimersByTime(300);
    changed();
    const callsOf = (times: number) => {
      get.mockClear();
      range(1, times).forEach(() => fake.changed(WORKTREE));
      vi.advanceTimersByTime(1);
      return get.mock.calls.length;
    };
    expect(callsOf(200)).toBe(callsOf(1));
    asked();
    // One that is not over when the rows are gone does nothing more.
    fake.traces.set(idOf(5), merged(5));
    fake.changed(WORKTREE);
    pulls.rest();
    vi.advanceTimersByTime(900);
    expect([asked(), heard()]).toEqual([['unwatch'], []]);
  });

  it('are told again to a page that was made anew', () => {
    const { fake, pulls, graph, heard, answer, changed } = setUp();
    pulls.tellAgain();
    pulls.show({ graph, first: 2, last: 6 });
    answer([3, 5]);
    const [first] = heard();
    pulls.tellAgain();
    expect(heard()).toEqual([first]);
    answer([]);
    expect(heard()).toEqual([]);
    // The page shows nothing of how sure an answer is, or of why there is no better one.
    fake.traces.set(idOf(3), { ...merged(3), circumstance: 'unreachable' });
    changed();
    expect(heard()).toEqual([]);
  });

  it('are told again in another graph, whose rows are others', () => {
    const { pulls, graph, graphOf, heard, answer } = setUp();
    answer([5]);
    pulls.show({ graph, first: 5, last: 6 });
    pulls.show({ graph, first: 4, last: 6 });
    expect(heard()).toHaveLength(1);
    pulls.show({ graph: graphOf(4), first: 5, last: 6 });
    expect(heard()).toMatchObject([{ graph: 4, pulls: [{ row: 5 }] }]);
  });

  it('are only read from the store when the user wants none looked up', () => {
    const { fake, pulls, graph, asked } = setUp();
    fake.state.mayLookUp = false;
    pulls.show({ graph, first: 2, last: 3 });
    vi.advanceTimersByTime(300);
    expect(asked()).toEqual([[]]);
    expect(fake.knownOnly.get('page')).toEqual([idOf(2), idOf(3)]);
  });

  it('are only read from the store while their column is hidden', () => {
    const view = { hasColumn: false };
    const { fake, pulls, graph, asked } = setUp(view);
    pulls.show({ graph, first: 2, last: 3 });
    vi.advanceTimersByTime(300);
    expect(asked()).toEqual([[]]);
    expect(fake.knownOnly.get('page')).toEqual([idOf(2), idOf(3)]);
    view.hasColumn = true;
    pulls.show({ graph, first: 2, last: 3 });
    vi.advanceTimersByTime(300);
    expect(asked()).toEqual([[2, 3]]);
  });

  it('are not looked up while nothing is shown, or for another repository', () => {
    const { fake, pulls, graph, heard, asked, changed } = setUp();
    pulls.show({ graph, first: 2, last: 3 });
    pulls.rest();
    vi.advanceTimersByTime(900);
    expect(asked()).toEqual([]);
    pulls.show({ graph, first: 2, last: 3 });
    vi.advanceTimersByTime(300);
    fake.traces.set(idOf(2), merged(2));
    changed({ ...WORKTREE, gitDir: '/other' });
    expect(heard()).toEqual([]);
    pulls.rest();
    pulls.rest();
    expect(asked()).toEqual([[2, 3], 'unwatch']);
    changed();
    expect(heard()).toEqual([]);
  });

  it('are the same for every commit that one brought in', () => {
    const { fake, pulls, graph, heard, changed } = setUp();
    pulls.show({ graph, first: 2, last: 4 });
    [2, 3].forEach((at) => fake.traces.set(idOf(at), merged(70)));
    changed();
    const pull = { number: 70, title: 'PR 70', state: 'merged' };
    expect(heard()).toEqual([
      {
        ...{ kind: 'pulls', graph: 3 },
        pulls: [
          { ...pull, row: 2 },
          { ...pull, row: 3 },
        ],
      },
    ]);
  });

  it('are those that the hover names beside the author', () => {
    const { fake, pulls, graph, heard } = setUp();
    const url = 'https://x.invalid';
    // One that was closed without a merge is told of with the commit too, though the grade says that none brought it.
    const closed = { number: 8, url, title: 'Not this way', state: 'closed' };
    fake.traces.set(idOf(2), {
      ...{ isStored: true, grade: 'none', pulls: [closed] },
    } as PullTrace);
    fake.traces.set(idOf(3), { isStored: true, grade: 'none' });
    pulls.show({ graph, first: 2, last: 3 });
    expect(heard()).toMatchObject([
      { pulls: [{ row: 2, number: 8, state: 'closed' }, { row: 3 }] },
    ]);
  });

  it('have the grade of their number until their state is known', () => {
    const { fake, pulls, graph, heard } = setUp();
    fake.traces.set(idOf(2), {
      ...{ isStored: false, grade: 'unconfirmed', number: 9 },
    });
    pulls.show({ graph, first: 2, last: 2 });
    const [told] = heard();
    expect(told).toMatchObject({
      pulls: [{ row: 2, number: 9, grade: 'unconfirmed' }],
    });
    fake.traces.set(idOf(2), merged(9));
    pulls.show({ graph, first: 2, last: 2 });
    expect(JSON.stringify(heard())).not.toContain('grade');
  });

  it('are not listened for any more once the page is closed', () => {
    const { fake } = setUp();
    const dispose = vi.fn();
    const pullRequests = {
      ...fake.pullRequests,
      onChange: () => ({ dispose }),
    };
    createRowPulls(
      ...([pullRequests, WORKTREE, 'page'] as const),
      ...([() => {}, () => true] as const),
    ).dispose();
    expect(dispose).toHaveBeenCalledOnce();
  });
});
