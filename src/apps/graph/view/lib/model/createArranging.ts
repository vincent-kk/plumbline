import type { AskedOrder } from '../../types/asked';
import { planRows, type Place } from '../operations/planRows';
import type { LoadedGraph } from './createLoadedGraph';
import { moveByOne } from './moveByOne';

/** Joins and moves commits of the current branch. */
export interface Arranging {
  /** Whether anything would be different afterwards. */
  changes(moving: readonly number[], place: Place): boolean;
  /**
   * Puts rows elsewhere, as they are on the screen now.
   * @param onLeft - Called when nothing comes of it, as when the user does not agree.
   */
  arrange(moving: readonly number[], place: Place, onLeft?: () => void): void;
  /** Joins these commits where the lowest of them is. */
  squash(commits: readonly string[]): void;
  /** Moves these commits by one place on their branch, 1 for down. */
  move(commits: readonly string[], by: 1 | -1): void;
}

/** What arranging needs from the page. */
export interface ArrangingNeeds {
  readonly shown: () => LoadedGraph | undefined;
  /** Gets the new order by ids, when there is anything to change, and what to call when nothing comes of it. */
  readonly onPlan: (order: AskedOrder, onLeft?: () => void) => void;
  /** Hears that nothing was asked: a commit is gone, or they cannot be joined any more. */
  readonly onRefused: (why: 'gone' | 'apart') => void;
}

/** Creates it. Commits that were chosen earlier are looked up again, and all of them have to be there. */
export function createArranging({
  onPlan,
  onRefused,
  shown,
}: ArrangingNeeds): Arranging {
  const own = () => shown()?.own ?? [];
  const arrange: Arranging['arrange'] = (moving, place, onLeft) => {
    const graph = shown();
    const groups = planRows(own(), moving, place);
    if (graph !== undefined && groups !== undefined) {
      const { idOf } = graph.placed;
      const joined = groups.find(({ rows }) => rows.length > 1)?.rows ?? [];
      const ends = [Math.min(...joined), Math.max(...joined)] as const;
      const order = {
        groups: groups.map(({ rows }) => ({ commits: rows.map(idOf) })),
        between: groups
          .flatMap(({ rows }) => (rows === joined ? [] : rows))
          .filter((row) => row > ends[0] && row < ends[1])
          .map(idOf),
      };
      onPlan(order, onLeft);
    }
  };
  /** Gives the rows of commits as they are now, from the top; nothing when one cannot be arranged. */
  const rowsOf = (commits: readonly string[]) => {
    const rows = commits.flatMap((id) => shown()?.rowOf(id) ?? []);
    const isWhole = rows.length === commits.length;
    if (isWhole && rows.every((row) => own().includes(row))) {
      return rows.toSorted((a, b) => a - b);
    }
    onRefused(isWhole ? 'apart' : 'gone');
    return undefined;
  };
  return {
    arrange,
    changes: (moving, place) => planRows(own(), moving, place) !== undefined,
    squash: (commits) => {
      const rows = rowsOf(commits);
      const row = rows?.at(-1);
      if (rows !== undefined && row !== undefined) {
        arrange(rows.slice(0, -1), { how: 'onto', row });
      }
    },
    move: (commits, by) => {
      const rows = rowsOf(commits);
      const place = rows && moveByOne(own(), rows, by);
      if (rows !== undefined && place !== undefined) {
        arrange(rows, place);
      }
    },
  };
}
