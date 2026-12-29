// filid:contract AC-graph-view-search
import { describe, expect, it } from 'vitest';
import { patternOf } from '#vscode/features/graph/host/lib/search/patternOf';
import { hitsIn } from '../lib/words/hitsIn';
import { createFinding } from '../lib/model/createFinding';
import { createLoadedGraph } from '../lib/model/createLoadedGraph';
import { findPlace } from '../lib/model/findPlace';
import { foundText } from '../lib/words/foundText';

const found = (
  request: number,
  graph: number,
  rows: readonly number[],
  state: 'done' | 'reading' = 'done',
) =>
  ({
    kind: 'found',
    request,
    graph,
    state,
    rows: Uint32Array.from(rows),
  }) as const;
const NO_CHANGES = { changed: 0, untracked: 0, conflicted: 0 };

describe('a place among what was found', () => {
  it('is the first one from the picked row on, and the first of all after the last', () => {
    expect(
      [undefined, 3, 5, 9].map((row) => findPlace([3, 5, 8], row)),
    ).toEqual([0, 0, 1, 0]);
    expect(findPlace([], 3)).toBeUndefined();
  });

  it('goes on in both ways, where the ends meet', () => {
    const from = (row: number) => [
      findPlace([3, 5, 8], row, -1),
      findPlace([3, 5, 8], row, 1),
    ];
    expect([3, 5, 8].map(from)).toEqual([
      [2, 1],
      [0, 2],
      [1, 0],
    ]);
    // From a row between two of them, neither is passed over.
    expect([4, 9, 1].map(from)).toEqual([
      [0, 1],
      [2, 0],
      [2, 0],
    ]);
  });
});

describe('a search', () => {
  it('passes over answers to an earlier one', () => {
    const finding = createFinding(() =>
      createLoadedGraph(1, undefined, NO_CHANGES),
    );
    finding.begin(4);
    expect(finding.take(found(3, 1, [1]))).toBe(false);
    expect(finding.placeOf(0)).toBeUndefined();
    expect(finding.take(found(4, 1, [], 'reading'))).toBe(false);
    expect(finding.take(found(4, 1, [2, 6]))).toBe(true);
    expect([finding.has(2), finding.has(3), finding.step(2, 1)]).toEqual([
      true,
      false,
      6,
    ]);
    finding.begin(5);
    expect(finding.has(2)).toBe(false);
  });

  it('moves nothing by its first answer once the user was brought elsewhere', () => {
    const finding = createFinding(() =>
      createLoadedGraph(1, undefined, NO_CHANGES),
    );
    finding.begin(1);
    finding.stay();
    expect(finding.take(found(1, 1, [2]))).toBe(false);
    expect(finding.has(2)).toBe(true);
    finding.begin(2);
    expect(finding.take(found(2, 1, [2]))).toBe(true);
  });

  it('tells that the titles are read before a graph is whole, until the answer or a refusal', () => {
    const finding = createFinding(() =>
      createLoadedGraph(5, undefined, NO_CHANGES),
    );
    const state = () => finding.placeOf(undefined)?.state;
    finding.begin(1);
    expect(state()).toBeUndefined();
    finding.take(found(1, 0, [], 'reading'));
    expect(state()).toBe('reading');
    finding.drop(7);
    expect(state()).toBe('reading');
    finding.drop(1);
    expect(state()).toBeUndefined();
    finding.take(found(1, 0, [], 'reading'));
    finding.take(found(1, 5, [2]));
    expect([state(), finding.has(2)]).toEqual(['done', true]);
    finding.take(found(1, 5, [], 'reading'));
    finding.begin(2);
    expect(state()).toBeUndefined();
  });

  it('answers for the graph that is shown, and moves nothing when it is read anew', () => {
    let shown = createLoadedGraph(1, 'a'.repeat(40), NO_CHANGES);
    const finding = createFinding(() => shown);
    finding.begin(1);
    finding.take(found(1, 1, [2]));
    expect(finding.take(found(1, 2, [], 'reading'))).toBe(false);
    expect(finding.take(found(1, 2, [7]))).toBe(false);
    expect(finding.has(2)).toBe(true);
    shown = createLoadedGraph(2, 'a'.repeat(40), { ...NO_CHANGES, changed: 1 });
    finding.settle();
    expect([finding.has(2), finding.has(8)]).toEqual([false, true]);
  });
});

describe('what is said of it', () => {
  it.each([
    [undefined, ''],
    [{ state: 'reading', count: 0 }, ''],
    [{ state: 'done', count: 0 }, 'No results'],
    [{ state: 'done', count: 12, at: 2 }, '3 of 12'],
    [{ state: 'bad-pattern', count: 0 }, 'Invalid pattern'],
    [{ state: 'too-slow', count: 0 }, 'Pattern too slow'],
  ] as const)('%o is told as "%s"', (place, text) => {
    expect(foundText(place)).toBe(text);
  });
});

describe('the letters that were found', () => {
  const search = { text: 'wall', isCaseSensitive: false, isPattern: false };
  const hits = (text: string, more = {}) =>
    hitsIn(text, patternOf({ ...search, ...more }) ?? /$^/g);

  it('are all of a text, with where each begins and ends', () => {
    expect(hits('Wall by wall')).toEqual([
      [0, 4],
      [8, 12],
    ]);
    expect(hits('Wall by wall', { isCaseSensitive: true })).toEqual([[8, 12]]);
    expect(hits('Doors')).toEqual([]);
  });

  it('are none for a pattern that finds a place without letters', () => {
    expect(hits('ab', { text: 'x*', isPattern: true })).toEqual([]);
  });
});
