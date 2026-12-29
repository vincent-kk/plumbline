// filid:contract AC-graph-view-lanes
import { describe, expect, it } from 'vitest';
import { createLaneLayout } from '../lib/lanes/createLaneLayout';
import type { LanePiece } from '../types/lanes';
import { checkLanes, type PlacedGraph } from './helpers/checkLanes';
import { laneRows, type Commits } from './helpers/laneRows';
import { place } from './helpers/place';
import { randomCommits, seeded } from './helpers/randomCommits';

/** The segments above each row of a range, as `top>bottom:line`. */
const drawn = (
  { segments, lanes }: PlacedGraph,
  from = 0,
  to = lanes.length,
) => {
  const { segments: numbers, segmentStarts } = segments(from, to);
  return Array.from({ length: to - from }, (_, row) =>
    Array.from(
      { length: segmentStarts[row + 1]! - segmentStarts[row]! },
      (_unused, index) => {
        const at = (segmentStarts[row]! + index) * 3;
        return `${numbers[at]}>${numbers[at + 1]}:${numbers[at + 2]}`;
      },
    ).join(' '),
  );
};

/** Shapes a random graph may miss, as commit and parents. */
const SHAPES: Readonly<Record<string, Commits>> = {
  'one commit': [[0, []]],
  'crossed merges': [
    [0, [1, 2]],
    [3, [2, 1]],
    [1, [4]],
    [2, [4]],
    [4, []],
  ],
  'a merge of four': [
    [0, [1, 2, 3, 4]],
    [4, [5]],
    [2, [5]],
    [3, [5]],
    [1, [5]],
    [5, []],
  ],
  'beginnings that are not joined': [
    [0, [1]],
    [1, []],
    [2, [3]],
    [3, []],
  ],
  'stashes on one commit': [
    [0, [2]],
    [1, [2]],
    [3, [2]],
    [2, []],
  ],
  'an end that was cut, beside a branch that goes on': [
    [0, [1]],
    [2, [3]],
    [1, []],
    [3, []],
  ],
  'a commit that names a parent twice': [
    [0, [1, 1, 2, 2]],
    [2, [1]],
    [1, []],
  ],
  'parents that have not come yet': [
    [0, [1, 9]],
    [1, [8]],
  ],
};

describe('the lanes', () => {
  it('put the first parent below and another one in the leftmost free lane', () => {
    // 0 merges 2 into 1; 3 is another branch from 4; 1 and 2 came from 4.
    const placed = place([
      [0, [1, 2]],
      [3, [4]],
      [2, [4]],
      [1, [4]],
      [5, [4]],
      [4, []],
    ]);
    expect([...placed.lanes]).toEqual([0, 2, 1, 0, 3, 0]);
    expect([...placed.lines]).toEqual([0, 2, 1, 0, 3, 0]);
    expect(drawn(placed)).toEqual([
      '',
      '0>0:0 0>1:1',
      '0>0:0 1>1:1 2>2:2',
      '0>0:0 1>1:1 2>2:2',
      '0>0:0 1>1:1 2>2:2',
      '0>0:0 1>0:1 2>0:2 3>0:3',
    ]);
    expect(placed.width).toBe(4);
  });

  it('are used again, by a line with a number of its own', () => {
    const placed = place([
      [0, [1]],
      [2, [1]],
      [1, [3, 4]],
      [4, [3]],
      [3, []],
    ]);
    expect([...placed.lanes]).toEqual([0, 1, 0, 1, 0]);
    expect([...placed.lines]).toEqual([0, 1, 0, 2, 0]);
  });

  it('join a line that waits for the same parent already', () => {
    const placed = place([
      [0, [2]],
      [1, [3, 2]],
      [3, [2]],
      [2, []],
    ]);
    expect(drawn(placed)).toEqual([
      '',
      '0>0:0',
      '0>0:0 1>1:1 1>0:0',
      '0>0:0 1>0:1',
    ]);
  });

  it('take the leftmost of several, free or waiting for the same parent', () => {
    const placed = place([
      [0, [9, 1, 2, 8, 7]],
      [1, []],
      [2, []],
      // The lanes 1 and 2 are free, then 1 and 3 wait for 8.
      [3, [8]],
      [4, [6, 8]],
    ]);
    expect([...placed.lanes]).toEqual([0, 1, 2, 1, 2]);
    // The commit 4 in lane 2 joined lane 1, not lane 3.
    const more = place([
      [0, [9, 1, 2, 8, 7]],
      [1, []],
      [2, []],
      [3, [8]],
      [4, [6, 8]],
      [7, []],
    ]);
    const joined = drawn(more, 5, 6)[0]?.split(' ');
    expect(joined?.filter((segment) => segment.startsWith('2>'))).toEqual([
      expect.stringMatching(/^2>2:/),
      expect.stringMatching(/^2>1:/),
    ]);
  });

  it.each(Object.entries(SHAPES))(
    'lead each row of %s to its parents',
    (_, commits) => {
      expect(checkLanes(commits, place(commits))).toEqual([]);
    },
  );

  it('lead each row of many random graphs to its parents, also in pieces', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const commits = randomCommits(150, seed);
      const whole = place(commits);
      expect(checkLanes(commits, whole), `seed ${seed}`).toEqual([]);
      const random = seeded(seed);
      const layout = createLaneLayout();
      const pieces: LanePiece[] = [];
      for (let from = 0; from < commits.length;) {
        const to = from + 1 + Math.floor(random() * 40);
        pieces.push(layout.add(laneRows(commits.slice(from, to))));
        from = to;
      }
      const joined = (field: 'lanes' | 'lines') =>
        pieces.flatMap((piece) => [...piece[field]]);
      expect(joined('lanes')).toEqual([...whole.lanes]);
      expect(joined('lines')).toEqual([...whole.lines]);
      expect(pieces.at(-1)?.width).toBe(whole.width);
      const { segments } = layout;
      expect(drawn({ ...whole, segments })).toEqual(drawn(whole));
    }
  });

  it('are the same for any rows that are asked for, however the rows came', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const commits = randomCommits(1100, seed);
      const whole = place(commits);
      expect(checkLanes(commits, whole), `seed ${seed}`).toEqual([]);
      const all = drawn(whole);
      const layout = createLaneLayout();
      for (let from = 0; from < commits.length; from += 300) {
        layout.add(laneRows(commits.slice(from, from + 300)));
      }
      const { segments } = layout;
      for (const [from, to] of [
        [0, 1],
        [290, 310],
        [511, 513],
        [512, 514],
        [1024, 1100],
        [700, 700],
      ] as const) {
        const part = drawn({ ...whole, segments }, from, to);
        expect(part, `seed ${seed}`).toEqual(all.slice(from, to));
        const { segments: numbers, segmentStarts } = segments(from, to);
        expect(numbers).toHaveLength(3 * segmentStarts.at(-1)!);
      }
    }
  });

  it('are refused for rows that were not placed', () => {
    const { segments } = place([
      [0, [1]],
      [1, []],
    ]);
    expect(segments(0, 2).segments).toHaveLength(3);
    for (const [from, to] of [
      [-1, 2],
      [2, 1],
      [0, 3],
    ] as const) {
      expect(() => segments(from, to)).toThrow(RangeError);
    }
  });

  it('are found for a screen of a graph whose lines are too many to keep', () => {
    // So many branches that are never joined; each row has a segment for each of them.
    const count = 20_000;
    const commits: Commits = Array.from({ length: count }, (_, row) => [
      row,
      [count + row],
    ]);
    const { segments, width } = place(commits);
    expect(width).toBe(count);
    const { segmentStarts } = segments(count - 2, count);
    expect(segmentStarts.at(-1)).toBe(2 * count - 3);
  });
});
