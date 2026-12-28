import { REMEMBERED_ROWS } from '../../constants/lane';
import type { LaneInput, LaneLayout } from '../../types/lanes';
import type { LaneState } from '../../types/laneState';
import { createLaneWalk } from './createLaneWalk';

/** Gives the parents of the row at a place of a piece. */
const parentsAt = ({ parents, parentStarts }: LaneInput, at: number) =>
  parents.subarray(parentStarts[at], parentStarts[at + 1]);

/**
 * Creates the placement of a graph's rows in lanes. It keeps the rows, and the lanes after every
 * `REMEMBERED_ROWS` of them, from which it finds the segments of the rows that are asked for.
 */
export function createLaneLayout(): LaneLayout {
  const walk = createLaneWalk();
  const pieces: { readonly first: number; readonly rows: LaneInput }[] = [];
  /** The lanes before the rows 0, `REMEMBERED_ROWS`, twice as many, and so on. */
  const remembered: LaneState[] = [];
  let count = 0;

  /** Calls back with each row of a range. */
  const forRows = (
    from: number,
    to: number,
    onRow: (commit: number, parents: Uint32Array, row: number) => void,
  ) => {
    for (const { first, rows } of pieces) {
      const end = Math.min(to - first, rows.commits.length);
      for (let at = Math.max(0, from - first); at < end; at++) {
        onRow(rows.commits[at]!, parentsAt(rows, at), first + at);
      }
    }
  };

  return {
    add: (rows) => {
      const lanes = new Uint32Array(rows.commits.length);
      const lines = new Uint32Array(rows.commits.length);
      rows.commits.forEach((commit, at) => {
        if ((count + at) % REMEMBERED_ROWS === 0) {
          remembered.push(walk.state());
        }
        const { lane, line } = walk.step(commit, parentsAt(rows, at));
        lanes[at] = lane;
        lines[at] = line;
      });
      pieces.push({ first: count, rows });
      count += rows.commits.length;
      return { lanes, lines, width: walk.width() };
    },
    segments: (from, to) => {
      if (from < 0 || from > to || to > count) {
        throw new RangeError('segments of rows that were not placed');
      }
      const segments: number[] = [];
      const segmentStarts = new Uint32Array(to - from + 1);
      const known = Math.floor(from / REMEMBERED_ROWS);
      const again = createLaneWalk(remembered[known]);
      const take = (...segment: number[]) => segments.push(...segment);
      forRows(known * REMEMBERED_ROWS, to, (commit, parents, row) => {
        again.step(commit, parents, row < from ? undefined : take);
        if (row >= from) {
          segmentStarts[row - from + 1] = segments.length / 3;
        }
      });
      return { segments: Uint32Array.from(segments), segmentStarts };
    },
  };
}
