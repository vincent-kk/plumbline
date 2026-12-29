import type { HostMessage } from '#vscode/features/graph/host';
import type { FoundPlace } from '../words/foundText';
import type { LoadedGraph } from './createLoadedGraph';
import { findPlace } from './findPlace';

type Found = Extract<HostMessage, { readonly kind: 'found' }>;

/** What was found, by the rows of the page. */
export interface Finding {
  /** Begins another search; an answer to an earlier one is passed over from now on. */
  begin(request: number): void;
  /** @returns Whether it is the first answer to this search, after which the first row is shown. */
  take(found: Found): boolean;
  /** The user is brought elsewhere, so the first answer moves nothing any more. */
  stay(): void;
  /** Ends a search that was refused. */
  drop(refused: number): void;
  /** Takes the rows of the graph that is shown now. */
  settle(): void;
  has(row: number): boolean;
  /**
   * Tells how much was found and where a row is among it.
   * @returns Nothing before there is an answer for the shown graph.
   */
  placeOf(row: number | undefined): FoundPlace | undefined;
  /** Gives the row to go to; see `findPlace`. */
  step(from: number | undefined, by: 0 | 1 | -1): number | undefined;
}

/** Keeps the answers of the last search, which come again for every graph that is read anew. */
export function createFinding(shown: () => LoadedGraph | undefined): Finding {
  const answers = new Map<number, Found>();
  let request = -1;
  /** The titles are read, which is told of no graph or of one that is not shown yet. */
  let isReading = false;
  let isFirst = true;
  let rows: readonly number[] = [];
  let quick: ReadonlySet<number> = new Set();
  const settle = () => {
    const graph = shown();
    const { rows: told = [] } = answers.get(graph?.graph ?? -1) ?? {};
    rows = Array.from(told, (row) => graph?.pageRow(row) ?? row);
    quick = new Set(rows);
  };
  return {
    settle,
    stay: () => {
      isFirst = false;
    },
    drop: (refused) => {
      if (refused === request) {
        answers.clear();
        isReading = false;
        settle();
      }
    },
    begin: (next) => {
      answers.clear();
      isReading = false;
      request = next;
      isFirst = true;
      settle();
    },
    take: (found) => {
      if (found.request !== request) {
        return false;
      }
      // A graph that another one has replaced does not come back, and 90,000 rows are not small.
      answers.forEach((_, graph) => {
        if (graph < (shown()?.graph ?? 0)) {
          answers.delete(graph);
        }
      });
      answers.set(found.graph, found);
      isReading = found.state === 'reading';
      settle();
      const wasFirst = isFirst;
      isFirst = isFirst && found.state !== 'done';
      return wasFirst && !isFirst;
    },
    has: (row) => quick.has(row),
    placeOf: (row) => {
      const answer = answers.get(shown()?.graph ?? -1);
      const at = findPlace(rows, row);
      if (answer === undefined) {
        return isReading ? { state: 'reading', count: 0 } : undefined;
      }
      return {
        ...{ state: answer.state, count: rows.length },
        ...(at !== undefined && { at }),
      };
    },
    step: (from, by) => rows[findPlace(rows, from, by) ?? -1],
  };
}
