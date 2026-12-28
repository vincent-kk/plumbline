// The checker itself: a graph that was changed after it was placed is found to be wrong.
import { expect, it } from 'vitest';
import { checkLanes, type PlacedGraph } from './helpers/checkLanes';
import type { Commits } from './helpers/laneRows';
import { place } from './helpers/place';

const COMMITS: Commits = [
  [0, [1, 2]],
  [2, [3]],
  [1, [3]],
  [3, []],
];

it('finds nothing wrong with what was placed', () => {
  expect(checkLanes(COMMITS, place(COMMITS))).toEqual([]);
});

it('finds every lane, line and end that was changed', () => {
  const { lanes, segments } = place(COMMITS);
  for (let at = 0; at < lanes.length; at++) {
    const placed = place(COMMITS);
    placed.lanes[at]! += 1;
    expect(checkLanes(COMMITS, placed), `lane ${at}`).not.toEqual([]);
  }
  const { segments: numbers } = segments(0, COMMITS.length);
  for (let at = 0; at < numbers.length; at++) {
    // The number of a line that ends at the next commit is told by nothing below it.
    if (at % 3 !== 2) {
      const changed: PlacedGraph = {
        ...place(COMMITS),
        segments: (from, to) => {
          const given = segments(from, to);
          given.segments[at]! += 1;
          return given;
        },
      };
      expect(checkLanes(COMMITS, changed), `segment ${at}`).not.toEqual([]);
    }
  }
});

it('finds other parents, a missing row and a width that is too small', () => {
  const swapped: Commits = [[0, [1]], ...COMMITS.slice(1)];
  expect(checkLanes(swapped, place(COMMITS))).not.toEqual([]);
  expect(checkLanes(COMMITS.slice(1), place(COMMITS))).not.toEqual([]);
  expect(checkLanes(COMMITS, { ...place(COMMITS), width: 1 })).not.toEqual([]);
});
