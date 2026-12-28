// filid:contract AC-graph-view-loaded
import { describe, expect, it } from 'vitest';
import { LIMITS } from '@apps/graph/host/constants/limits';
import { createGraphModel } from '../lib/model/createGraphModel';
import type { HostMessage } from '@apps/graph/host';
import { heardRefs, heardRows, heardState } from './helpers/heardGraph';
import type { Commits } from './helpers/laneRows';
import { idOf } from './helpers/piecesOf';

const LINE: Commits = [
  [0, [1]],
  [1, [2]],
  [2, []],
];
const changes = (changed: number): HostMessage => ({
  ...{ kind: 'changes', changes: { changed, untracked: 0, conflicted: 0 } },
});
const texts = (
  graph: number,
  first: number,
  ...titles: string[]
): HostMessage => ({
  ...{ kind: 'texts', graph, first },
  texts: titles.map((title) => ({ author: 'Ann', authorTime: 1, title })),
});
/** A model that heard this, with the ids of its rows. */
const heard = (...messages: readonly HostMessage[]) => {
  const model = createGraphModel();
  messages.forEach(model.take);
  const ids = () =>
    Array.from({ length: model.shown?.placed.count ?? 0 }, (_, row) =>
      model.shown?.placed.idOf(row),
    );
  return { model, ids };
};

describe('a graph as it is told', () => {
  it('counts the row of the changes, which the host does not', () => {
    const { ids, model } = heard(
      heardRefs(0),
      changes(1),
      ...heardRows(1, LINE),
    );
    expect(ids()).toEqual(['', idOf(0), idOf(1), idOf(2)]);
    expect(model.shown?.hostRow(2)).toBe(1);
    expect(model.shown?.pageRow(1)).toBe(2);
    model.take({ kind: 'own', graph: 1, rows: [0, 1] });
    expect(model.shown?.own).toEqual([1, 2]);
  });

  it('has the titles that come with its first rows when it is drawn', () => {
    const [first, ...others] = heardRows(1, LINE, [2]);
    if (first?.kind !== 'rows') {
      throw new Error('no rows');
    }
    const model = createGraphModel();
    model.take(heardRefs(0));
    const run = (row: number, title: string) => ({
      ...{ first: row, texts: [{ author: 'Ann', authorTime: 1, title }] },
    });
    expect(
      model.take({ ...first, texts: [run(0, 'Zero'), run(1, 'One')] }),
    ).toEqual({ rows: 'begun' });
    // A later piece can bring those of rows before it.
    const [second] = others;
    if (second?.kind !== 'rows') {
      throw new Error('no second piece');
    }
    expect(
      model.take({ ...second, texts: [run(0, 'Zero'), run(2, 'Two')] }),
    ).toEqual({ rows: 'more', texts: [2] });
    expect([0, 1, 2].map((row) => model.titleOf(idOf(row)))).toEqual([
      ...['Zero', 'One', 'Two'],
    ]);
  });

  it('takes the row of the changes away and puts it back', () => {
    const { ids, model } = heard(heardRefs(0), ...heardRows(1, LINE, [1]));
    expect(model.take(changes(2))).toEqual({ rows: 'moved' });
    expect(ids()).toHaveLength(4);
    expect(model.take(changes(3))).toEqual({ texts: [0] });
    expect(model.take(changes(0))).toEqual({ rows: 'moved' });
    expect(ids()).toEqual([idOf(0), idOf(1), idOf(2)]);
  });

  it('has a row for an operation without a changed file', () => {
    const pending = { changed: 0, untracked: 0, conflicted: 0 };
    const { ids } = heard(heardRefs(0), ...heardRows(1, LINE), {
      ...{ kind: 'changes', changes: { ...pending, operation: 'rebase' } },
    });
    expect(ids()).toHaveLength(4);
  });

  it('has no row for changes once HEAD is known to be in no row', () => {
    const { ids, model } = heard(
      heardRefs(7),
      changes(1),
      ...heardRows(1, LINE),
    );
    expect(ids()).toHaveLength(4);
    expect(model.take(heardState(1, 'whole'))).toEqual({ rows: 'moved' });
    expect(ids()).toHaveLength(3);
  });

  it('shows the old graph until the new one is placed', () => {
    const { ids, model } = heard(heardRefs(0), ...heardRows(1, LINE));
    const [first, second] = heardRows(2, LINE.slice(0, 2), [1]);
    expect([first, second].map((one) => one && model.take(one))).toEqual([
      {},
      {},
    ]);
    expect([model.shown?.graph, ids().length]).toEqual([1, 3]);
    expect(model.take({ kind: 'place', graph: 2 })).toEqual({ rows: 'moved' });
    expect([model.shown?.graph, ids().length]).toEqual([2, 2]);
    // Said again, or of a graph nobody told of, it means nothing.
    expect(model.take({ kind: 'place', graph: 2 })).toEqual({});
  });

  it('keeps HEAD of the old graph while the new one is told', () => {
    const { model } = heard(
      ...[heardRefs(0), changes(1), ...heardRows(1, LINE)],
      ...[heardState(1, 'whole'), heardRefs(9)],
    );
    expect(model.shown?.placed.headRow).toBe(1);
    expect(model.shown?.placed.offset).toBe(1);
  });

  it('keeps what a commit says for the next graph', () => {
    const { model } = heard(heardRefs(0), ...heardRows(1, LINE));
    expect(model.take(texts(1, 1, 'One', 'Two'))).toEqual({ texts: [1, 2] });
    model.take({ kind: 'pulls', graph: 1, pulls: [{ row: 1, number: 5 }] });
    // The rows are the same commits one place further down.
    model.take(changes(1));
    expect(model.factsOf(2).words).toMatchObject({
      subject: 'One',
      pull: { number: 5 },
    });
    heardRows(2, LINE).forEach(model.take);
    model.take({ kind: 'place', graph: 2 });
    expect(model.factsOf(2).words?.subject).toBe('One');
  });

  it('writes only rows again that say something else', () => {
    const { model } = heard(
      heardRefs(0),
      ...heardRows(1, LINE),
      texts(1, 0, 'A'),
    );
    expect(model.take(texts(1, 0, 'A', 'B'))).toEqual({ texts: [1] });
    const pull = (state?: 'open' | 'merged'): HostMessage => ({
      ...{ kind: 'pulls', graph: 1 },
      pulls: [{ row: 0, number: 5, ...(state && { state }) }],
    });
    const rows = [pull(), pull(), pull('open'), pull('merged')].map(model.take);
    expect(rows.map((one) => one.texts)).toEqual([[0], [], [0], [0]]);
    const graded = (grade: 'open' | 'unconfirmed'): HostMessage => ({
      ...{ kind: 'pulls', graph: 1 },
      pulls: [{ row: 0, number: 5, grade }],
    });
    model.take(graded('open'));
    expect(model.take(graded('unconfirmed'))).toEqual({ texts: [0] });
    expect(model.factsOf(0).words?.pull?.grade).toBe('unconfirmed');
    const none: HostMessage = { kind: 'pulls', graph: 1, pulls: [{ row: 0 }] };
    expect(model.take(none)).toEqual({ texts: [0] });
    expect(model.factsOf(0).words?.pull).toBeUndefined();
  });

  it('forgets everything with another repository', () => {
    const { model } = heard(
      heardRefs(0),
      changes(1),
      ...heardRows(1, LINE),
      texts(1, 0, 'A'),
    );
    const filters = {
      hidesInactive: false,
      hidesLocal: false,
      hidesRemote: false,
      inactiveDays: 90,
    };
    const none = {
      hidesTags: false,
      hidesStashes: false,
      onlyBranches: [],
      hiddenRemotes: [],
    };
    model.take({
      ...{ kind: 'opened', token: 't', repositories: ['r'], place: 0, filters },
      form: { ...none, order: 'date', firstParentOnly: false },
      ...{ limits: LIMITS, looksUpPulls: false },
      filesView: { isList: false, isCompact: true },
      columns: { date: true, author: true, commit: true, pull: true },
    });
    expect([model.shown, model.refs, model.changes.changed]).toEqual([
      undefined,
      undefined,
      0,
    ]);
    [heardRefs(0), ...heardRows(1, LINE)].forEach(model.take);
    expect(model.factsOf(0).words).toBeUndefined();
  });
});
