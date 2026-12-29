import type { LanePiece, LaneSegments } from '../../types/lanes';
import type { Commits } from './laneRows';

/** Where a line leads that goes on below the last row. */
const BELOW = -1;

/** The rows whose segments are asked for at once. */
const BLOCK = 512;

/** A placed graph: its rows, and what gives the segments above some of them. */
export interface PlacedGraph extends LanePiece {
  readonly segments: (from: number, to: number) => LaneSegments;
}

/** A segment as an object. */
interface Segment {
  readonly top: number;
  readonly bottom: number;
  readonly line: number;
}

/** Gives the segments above any row, block by block. */
function segmentReader({ segments, lanes }: PlacedGraph) {
  let first = -1;
  let block: LaneSegments | undefined;
  return (row: number): Segment[] => {
    const from = row - (row % BLOCK);
    if (block === undefined || from !== first) {
      first = from;
      block = segments(from, Math.min(from + BLOCK, lanes.length));
    }
    const { segments: numbers, segmentStarts } = block;
    const start = segmentStarts[row - from]!;
    const count = segmentStarts[row - from + 1]! - start;
    return Array.from({ length: count }, (_, index) => {
      const at = (start + index) * 3;
      return {
        top: numbers[at]!,
        bottom: numbers[at + 1]!,
        line: numbers[at + 2]!,
      };
    });
  };
}

/**
 * Follows every line of a placed graph and compares where it leads with the parents. It shares
 * nothing with the placement: it goes from the last row up and looks at the drawn lines only.
 * @returns What is wrong, in words with the row; nothing for a right one.
 */
export function checkLanes(commits: Commits, placed: PlacedGraph): string[] {
  const wrong: string[] = [];
  const rows = new Set(commits.map(([commit]) => commit));
  if (placed.lanes.length !== commits.length) {
    return ['the rows are not as many as the commits'];
  }
  const segmentsAbove = segmentReader(placed);
  /** For each lane of the row below, the commit a line in it leads to. */
  let below = new Map<number, number>();
  let gap: Segment[] = [];
  for (let row = commits.length - 1; row >= 0; row--) {
    const [commit, parents] = commits[row]!;
    const lane = placed.lanes[row]!;
    const isLast = row === commits.length - 1;
    /** The segments of the gap below by the lane they leave from. */
    const leaving = new Map<number, Segment[]>();
    for (const segment of gap) {
      const others = leaving.get(segment.top) ?? [];
      leaving.set(segment.top, [...others, segment]);
    }
    const found = (leaving.get(lane) ?? []).map(
      ({ bottom }) => below.get(bottom) ?? NaN,
    );
    const expected = [...new Set(parents)].map((parent) =>
      rows.has(parent) ? parent : BELOW,
    );
    if (!isLast && String(found.sort()) !== String(expected.sort())) {
      wrong.push(`row ${row} leads to ${found} and not to ${expected}`);
    }
    const here = new Map<number, number>([[lane, commit]]);
    const above = segmentsAbove(row);
    for (const { bottom, line } of above) {
      if (bottom >= placed.width) {
        wrong.push(`row ${row} has a line outside of the width`);
      }
      if (bottom === lane) {
        continue;
      }
      const next = leaving.get(bottom) ?? [];
      const [only] = next;
      if (next.length > 1 || (!isLast && only === undefined)) {
        wrong.push(`the line ${line} breaks at row ${row}`);
      }
      if (only !== undefined && only.line !== line) {
        wrong.push(`the line ${line} becomes ${only.line} at row ${row}`);
      }
      here.set(bottom, (only && below.get(only.bottom)) ?? BELOW);
    }
    for (const [top, segments] of leaving) {
      if (!here.has(top)) {
        wrong.push(`a line begins from nothing at row ${row}`);
      }
      const bottoms = segments.map(({ bottom }) => bottom);
      if (new Set(bottoms).size !== bottoms.length) {
        wrong.push(`a line is drawn twice below row ${row}`);
      }
    }
    if (lane >= placed.width) {
      wrong.push(`row ${row} is outside of the width`);
    }
    below = here;
    gap = above;
  }
  if (gap.length > 0) {
    wrong.push('there is a line above the first row');
  }
  return wrong;
}
