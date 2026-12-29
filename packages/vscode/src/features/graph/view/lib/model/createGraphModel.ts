import type {
  GraphChanges,
  GraphRefs,
} from '@plumbline/core/features/graph/data';
import type { GraphState, HostMessage } from '#vscode/features/graph/host';
import { ROW_FLAG } from '@plumbline/core/features/graph/data/constants/rowFlag';
import type { RefLabel } from '../../types/refLabel';
import type { RowFacts, RowWords } from '../../types/row';
import { refLabels } from '../labels/refLabels';
import { createLoadedGraph, type LoadedGraph } from './createLoadedGraph';

/** What a message changed on the screen. */
export interface Change {
  /**
   * `begun`: the first rows are here. `more`: rows came below the others. `moved`: rows are elsewhere
   * now. `named`: other references are named.
   */
  readonly rows?: 'begun' | 'more' | 'moved' | 'named';
  /** Rows that say something else now. */
  readonly texts?: readonly number[];
}

/** All that was told of the repository, and which graph is shown. */
export interface GraphModel {
  readonly shown: LoadedGraph | undefined;
  readonly refs: GraphRefs | undefined;
  readonly changes: GraphChanges;
  /** That of the shown graph. */
  readonly state: GraphState | undefined;
  factsOf(row: number): RowFacts;
  /** The title of a commit that was read, also of one that is not in the graph any more. */
  titleOf(id: string): string | undefined;
  take(message: HostMessage): Change;
}

const NO_CHANGES: GraphChanges = { changed: 0, untracked: 0, conflicted: 0 };
const headOf = (refs: GraphRefs | undefined) =>
  refs === undefined || refs.head.kind === 'unborn'
    ? undefined
    : refs.head.commit;

/** Creates the model without a graph. It draws nothing and says nothing to the host. */
export function createGraphModel(): GraphModel {
  const words = new Map<string, RowWords>();
  const states = new Map<number, GraphState>();
  let labels: ReadonlyMap<string, readonly RefLabel[]> = new Map();
  let refs: GraphRefs | undefined;
  let changes = NO_CHANGES;
  let shown: LoadedGraph | undefined;
  /** The one that is told while the old one is still shown. */
  let coming: LoadedGraph | undefined;

  const graphOf = (graph: number) =>
    [shown, coming].find((one) => one?.graph === graph);
  /** Changes what stands above the commits, in both graphs. */
  const settle = (): boolean => {
    const head = headOf(refs);
    coming?.setChanges(head, changes);
    const now = shown;
    // The commit of a new `HEAD` comes with the next graph; until then the old one keeps its own.
    const isHere =
      head === undefined || !now?.isWhole || now.rowOf(head) !== undefined;
    const kept = isHere ? head : now?.head;
    return now?.setChanges(kept, changes) ?? false;
  };
  /**
   * Keeps what rows say, from one on, by the ids of their commits.
   * @returns The rows to write again. The same is told often, and a row takes a while to write.
   */
  const learn = (
    graph: number,
    first: number,
    texts: Extract<HostMessage, { kind: 'texts' }>['texts'],
  ): Change => {
    const of = graphOf(graph);
    const changed = texts.flatMap((text, at) => {
      const row = of?.pageRow(first + at) ?? 0;
      const id = of?.placed.idOf(row) ?? '';
      if (id === '' || words.has(id)) {
        return [];
      }
      const { author, authorTime: authoredAt, title: subject } = text;
      words.set(id, { author, authoredAt, subject });
      return [row];
    });
    return { texts: of === shown ? changed : [] };
  };
  const addRows = ({
    graph,
    piece,
    texts = [],
  }: Extract<HostMessage, { kind: 'rows' }>): Change => {
    const learnAll = () =>
      texts.flatMap((run) => learn(graph, run.first, run.texts).texts ?? []);
    if (piece.firstRow > 0) {
      const of = graphOf(graph);
      of?.add(piece);
      const changed = learnAll();
      return of !== undefined && of === shown
        ? { rows: 'more', ...(changed.length > 0 && { texts: changed }) }
        : {};
    }
    const made = createLoadedGraph(graph, headOf(refs), changes);
    made.add(piece);
    const isFirst = shown === undefined;
    [shown, coming] = isFirst ? [made, coming] : [shown, made];
    learnAll();
    return isFirst ? { rows: 'begun' } : {};
  };

  return {
    get shown() {
      return shown;
    },
    get refs() {
      return refs;
    },
    get changes() {
      return changes;
    },
    get state() {
      return shown && states.get(shown.graph);
    },
    factsOf: (row) => {
      const id = shown?.placed.idOf(row) ?? '';
      return {
        id,
        words: words.get(id),
        labels: labels.get(id) ?? [],
        isMerge: ((shown?.placed.flagsOf(row) ?? 0) & ROW_FLAG.merge) > 0,
        isCurrent: row === shown?.placed.headRow,
      };
    },
    titleOf: (id) => words.get(id)?.subject,
    take: (message) => {
      switch (message.kind) {
        case 'opened':
          [words, states].forEach((kept) => kept.clear());
          [shown, coming, refs] = [undefined, undefined, undefined];
          [changes, labels] = [NO_CHANGES, new Map()];
          return {};
        case 'refs':
          ({ refs } = message);
          labels = refLabels(refs);
          return { rows: settle() ? 'moved' : 'named' };
        case 'changes':
          ({ changes } = message);
          return settle()
            ? { rows: 'moved' }
            : { texts: shown?.placed.offset === 1 ? [0] : [] };
        case 'rows':
          return addRows(message);
        case 'place':
          if (coming?.graph !== message.graph) {
            return {};
          }
          states.delete(shown?.graph ?? -1);
          [shown, coming] = [coming, undefined];
          return { rows: 'moved' };
        case 'state': {
          const { graph, state } = message;
          states.set(graph, state);
          const of = graphOf(graph);
          const hasMoved = of?.setState(state) ?? false;
          return hasMoved && of === shown ? { rows: 'moved' } : {};
        }
        case 'own':
          graphOf(message.graph)?.setOwn(message.rows);
          return {};
        case 'texts':
          return learn(message.graph, message.first, message.texts);
        default:
          return {};
      }
    },
  };
}
