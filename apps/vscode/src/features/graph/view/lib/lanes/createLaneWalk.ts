import { FREE_LANE } from '../../constants/lane';
import type { LaneState } from '../../types/laneState';

/** Goes from row to row and keeps which lines are in which lanes. */
export interface LaneWalk {
  /**
   * Goes on to the next row.
   * @param onSegment - Hears each segment above the row.
   * @returns The lane of its commit and the number of its line.
   */
  step(
    commit: number,
    parents: Uint32Array,
    onSegment?: (top: number, bottom: number, line: number) => void,
  ): { readonly lane: number; readonly line: number };
  /** The lanes in use at the widest place since the walk began. */
  width(): number;
  /** A copy of what a walk needs to go on from here. */
  state(): LaneState;
}

/**
 * Creates the walk over a graph's rows (card `gv-4`). Each lane waits for one commit, the parent
 * its line leads to.
 * @param from - Where to go on; the beginning of the graph when omitted.
 */
export function createLaneWalk(from?: LaneState): LaneWalk {
  const waiting = [...(from?.waiting ?? [])];
  const numbers = [...(from?.numbers ?? [])];
  let begun = from?.begun ?? [];
  let joined = from?.joined ?? [];
  let nextNumber = from?.nextNumber ?? 0;
  let width = 0;

  /** Begins a line in the leftmost free lane. */
  const begin = (commit: number): number => {
    const free = waiting.indexOf(FREE_LANE);
    const lane = free === -1 ? waiting.length : free;
    waiting[lane] = commit;
    numbers[lane] = nextNumber++;
    width = Math.max(width, lane + 1);
    return lane;
  };

  /** Tells the segments that end at the row of `commit`, whose lane is `own`. */
  const tell = (
    commit: number,
    own: number,
    onSegment: (top: number, bottom: number, line: number) => void,
  ) => {
    const tops = new Map(begun.map(([top, lane]) => [lane, top]));
    waiting.forEach((awaited, lane) => {
      if (awaited !== FREE_LANE) {
        const bottom = awaited === commit ? own : lane;
        onSegment(tops.get(lane) ?? lane, bottom, numbers[lane]!);
      }
    });
    joined.forEach(([top, lane]) => onSegment(top, lane, numbers[lane]!));
  };

  return {
    step: (commit, parents, onSegment) => {
      const awaited = waiting.indexOf(commit);
      if (onSegment !== undefined) {
        tell(commit, awaited, onSegment);
      }
      // The other lanes that waited for the commit end here.
      for (
        let lane = waiting.indexOf(commit, awaited + 1);
        awaited !== -1 && lane !== -1;
        lane = waiting.indexOf(commit, lane + 1)
      ) {
        waiting[lane] = FREE_LANE;
      }
      const own = awaited === -1 ? begin(commit) : awaited;
      const line = numbers[own]!;
      const [first, ...others] = new Set(parents);
      waiting[own] = first ?? FREE_LANE;
      const begins: [number, number][] = [];
      const joins: [number, number][] = [];
      for (const parent of others) {
        const lane = waiting.indexOf(parent);
        if (lane === -1) {
          begins.push([own, begin(parent)]);
        } else {
          joins.push([own, lane]);
        }
      }
      begun = begins;
      joined = joins;
      return { lane: own, line };
    },
    width: () => width,
    state: () => ({
      waiting: [...waiting],
      numbers: [...numbers],
      ...{ begun, joined, nextNumber },
    }),
  };
}
