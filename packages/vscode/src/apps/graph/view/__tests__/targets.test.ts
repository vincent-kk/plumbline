// filid:contract AC-graph-view-targets
import { describe, expect, it, vi } from 'vitest';
import { chosenAt } from '../lib/model/chosenAt';
import { createArranging } from '../lib/model/createArranging';
import { createGraphModel } from '../lib/model/createGraphModel';
import { createLoadedGraph } from '../lib/model/createLoadedGraph';
import { rowMenu } from '../lib/operations/menus/rowMenu';
import type { MenuItem } from '../types/menuItem';
import { nameOf } from './helpers/facts';
import { asPiece, heardRefs, heardRows } from './helpers/heardGraph';
import { idOf, piecesOf } from './helpers/piecesOf';

const NONE = { changed: 1, untracked: 0, conflicted: 0 };
/** A graph of commits that follow each other, by their numbers from the top, below a row of changes. */
const graphOf = (numbers: readonly number[], own = numbers) => {
  const graph = createLoadedGraph(1, idOf(numbers[0] ?? 0), NONE);
  const rows = numbers.map((one, at) => {
    const next = numbers[at + 1];
    return [one, next === undefined ? [] : [next]] as const;
  });
  piecesOf(rows).forEach((piece) => graph.add(asPiece(piece)));
  graph.setOwn(own.map((one) => numbers.indexOf(one)));
  return graph;
};
/** Arranges in a graph that can be read again. */
const setup = (numbers: readonly number[], own?: readonly number[]) => {
  let graph = graphOf(numbers, own);
  const plans: string[][] = [];
  const refused: string[] = [];
  const arranging = createArranging({
    shown: () => graph,
    onPlan: ({ groups }) =>
      plans.push(groups.map(({ commits }) => commits.map(numberOf).join('+'))),
    onRefused: (why) => refused.push(why),
  });
  return {
    ...{ arranging, plans, refused },
    readAgain: (next: readonly number[], nextOwn?: readonly number[]) => {
      graph = graphOf(next, nextOwn);
    },
  };
};
const ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const numberOf = (id: string) => ALL.findIndex((one) => idOf(one) === id);
const idsOf = (...numbers: readonly number[]) => numbers.map(idOf);

describe('what a row stands for', () => {
  const graph = graphOf([1, 2, 3, 4]);
  const picked = { row: 4, anchor: 2, rows: [2, 3] };

  it('is all that is picked when it is one of these', () => {
    expect(chosenAt(graph, picked, 3)).toEqual({
      ...{ row: 3, rows: [2, 3], id: idOf(3), commits: idsOf(2, 3) },
    });
  });

  it('is the row alone when the keys stand beside those that are picked', () => {
    const alone = { row: 4, rows: [4], id: idOf(4), commits: idsOf(4) };
    expect(chosenAt(graph, picked, 4)).toEqual(alone);
    expect(chosenAt(graph, undefined, 4)).toEqual(alone);
  });
});

describe('commits that were chosen before the graph was read again', () => {
  it('are joined and moved wherever they are now', () => {
    const { arranging, plans, readAgain } = setup([1, 2, 3, 4]);
    arranging.squash(idsOf(1, 3));
    readAgain([8, 9, 1, 2, 3, 4]);
    arranging.squash(idsOf(3, 1));
    arranging.move(idsOf(2), 1);
    arranging.move(idsOf(2), -1);
    expect(plans).toEqual([
      ['3+1', '2'],
      ['3+1', '2', '9', '8'],
      ['2', '3', '1', '9', '8'],
      ['1', '2', '9', '8'],
    ]);
  });

  it('are not joined at all when one of them is gone', () => {
    const { arranging, plans, readAgain, refused } = setup([1, 2, 3, 4]);
    readAgain([1, 3, 4]);
    arranging.squash(idsOf(1, 2, 3));
    arranging.move(idsOf(2), 1);
    expect([plans, refused]).toEqual([[], ['gone', 'gone']]);
  });

  it('are not joined when they are not all of the branch any more', () => {
    const { arranging, plans, readAgain, refused } = setup([1, 2, 3, 4]);
    readAgain([1, 2, 3, 4], [1, 2]);
    arranging.squash(idsOf(2, 3));
    expect([plans, refused]).toEqual([[], ['apart']]);
  });

  it('are told apart from those that will lie above the joined one', () => {
    const graph = graphOf([1, 2, 3, 4]);
    const between: (readonly string[])[] = [];
    const { squash } = createArranging({
      ...{ shown: () => graph, onRefused: () => undefined },
      onPlan: (order) => between.push(order.between),
    });
    squash(idsOf(1, 3));
    squash(idsOf(1, 2));
    expect(between).toEqual([idsOf(2), []]);
  });

  it('go with what brings back the choice before a drag', () => {
    const onPlan = vi.fn();
    const { arrange } = createArranging({
      ...{ shown: () => graphOf([1, 2, 3]), onRefused: () => undefined },
      onPlan,
    });
    const pickAgain = () => undefined;
    arrange([1], { how: 'onto', row: 2 }, pickAgain);
    expect(onPlan).toHaveBeenCalledWith(expect.anything(), pickAgain);
  });

  it('stay as they are where a move leads nowhere', () => {
    const { arranging, plans, refused } = setup([1, 2]);
    arranging.move(idsOf(1), -1);
    expect([plans, refused]).toEqual([[], []]);
    expect(arranging.changes([1], { how: 'below', row: 1 })).toBe(false);
  });
});

describe('the menu of a row', () => {
  const model = createGraphModel();
  [
    heardRefs(1),
    ...heardRows(1, [
      [1, [2]],
      [2, [3]],
      [3, []],
    ]),
  ].forEach((message) => model.take(message));
  model.take({ kind: 'own', graph: 1, rows: [0, 1, 2] });
  /** The commits that each entry was about, those behind another entry too. */
  const aboutOf = (row: number, rows: readonly number[]) => {
    const about = new Set<string>();
    const { shown } = model;
    if (shown === undefined) {
      return [];
    }
    const [first = 0] = rows;
    const chosen = chosenAt(shown, { row, anchor: first, rows }, row);
    const hear = (commit: string) => void about.add(String(numberOf(commit)));
    const press = (items: readonly MenuItem[]): void =>
      items.forEach((item) => {
        if (item !== 'line') {
          item.onPress?.();
          item.follows?.(() => undefined);
          press(item.opens?.() ?? []);
        }
      });
    const items = rowMenu(model, chosen, undefined, {
      ...{ commandKey: 'Ctrl', current: 'main', remote: 'o' },
      ask: (_, { commit }) => hear(commit),
      copy: (text) => (numberOf(text) < 0 ? undefined : hear(text)),
      compare: { nameOf, onCompare: hear, onMark: hear, marked: idOf(9) },
      pull: { follow: (id) => (hear(id), () => {}), lookUp() {}, open: hear },
      onMove: () => chosen.commits.forEach(hear),
      onSquash: () => chosen.commits.forEach(hear),
    });
    press(items);
    return [...about].sort();
  };

  it('is about one commit only, also where the keys stand beside a picked one', () => {
    expect(aboutOf(2, [0])).toEqual(['3']);
    expect(aboutOf(0, [0])).toEqual(['1']);
  });

  it('is about all that is picked on one of these', () => {
    expect(aboutOf(1, [0, 1])).toEqual(['1', '2']);
  });
});
