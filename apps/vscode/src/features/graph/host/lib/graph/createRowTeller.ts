import {
  ROWS_AROUND_HEAD,
  type CommitText,
  type GraphHead,
  type GraphPiece,
} from '@plumbline/core/features/graph/data';
import type { Sha } from '@plumbline/core/tools/git';
import { LIMITS } from '../../constants/limits';
import { POLICY } from '../../constants/policy';
import type { HostMessage } from '../../types/hostMessage';
import { textRuns } from '../texts/textRuns';
import {
  createHeldGraph,
  type HeldGraph,
  type HeldRow,
} from './createHeldGraph';
import { joinPieces } from './joinPieces';
import { ownRows } from './ownRows';
import { reachedFrom } from './reachedFrom';

/** Tells the page the rows of graph after graph, and what it holds in them. */
export interface RowTeller {
  /**
   * The next rows of the reader; the first ones begin another graph.
   * @param texts - What is known of the texts of the rows so far, by their commits.
   */
  onPiece(piece: GraphPiece, texts?: ReadonlyMap<Sha, CommitText>): void;
  /** Says that no more rows come. */
  onEnd(): void;
  /**
   * Says that no more rows come since git failed. The last graph that was read to its end is shown again: all
   * rows of a moment ago are worth more than the first ones of now.
   */
  onFail(): void;
  /** Says what is checked out, before the rows of it. */
  onHead(head: GraphHead): void;
  /** Says at which commits the next graph begins, before its rows. */
  onStarts(starts: readonly Sha[]): void;
  /** Says whether the rows that come now follow the first parent of each commit alone. */
  onForm(isFirstParentOnly: boolean): void;
  /** Tells everything again to a page that was made anew. */
  tellAgain(): void;
  /** The graph that the page shows; a message about another one is out of date. */
  shown(): HeldGraph | undefined;
  /** The graph that was begun last. */
  latest(): HeldGraph | undefined;
  /** Remembers which rows of the graph that is shown are on the screen, from the first to the last. */
  see(first: number, last: number): void;
  /** Remembers the commit whose details are open; missing when none are. */
  open(row?: HeldRow): void;
  /** Remembers the selected commits. */
  select(rows: readonly HeldRow[]): void;
}

/**
 * Creates it. While another graph comes the page goes on showing the one before, until the commit that holds the screen in its
 * place was told again or is sure not to come. At the top nothing does, so there the next graph is shown with its first rows.
 * @param nextCount - Gives each graph of the window a count of its own, so that a message about a graph of
 *   another repository is known to be out of date too.
 */
export function createRowTeller(
  post: (message: HostMessage) => void,
  nextCount: () => number,
): RowTeller {
  let shown: HeldGraph | undefined;
  let latest: HeldGraph | undefined;
  /** The last one that was read to its end. */
  let whole: HeldGraph | undefined;
  let head: GraphHead | undefined;
  let starts: readonly Sha[] | undefined;
  /** The commits on the screen from the top, and whether the first of them is the first of the graph. */
  let seen: { readonly commits: readonly Sha[]; readonly isTop: boolean } = {
    ...{ commits: [], isTop: true },
  };
  let open: Sha | undefined;
  let isFirstParentOnly = false;
  /** What `held` found out last, until something is another one that it depends on: it can look through all rows. */
  let holding: { readonly commit: Sha | undefined } | undefined;
  let selected: readonly Sha[] = [];
  /** What was told of the latest graph last, to tell only what is another. */
  let told = { own: '', selection: '' };
  /** Begins to tell of a graph of which the page knows nothing: nothing is selected in it. */
  const begin = () => {
    told = { own: '', selection: JSON.stringify([[], 0]) };
  };
  const tellRows = ({ count: graph, pieces }: HeldGraph) =>
    pieces.forEach((piece) => post({ kind: 'rows', graph, piece }));
  /** Tells the rows to a page without a graph, which is opened at `HEAD` when that is in the first piece. */
  const tellFirstRows = ({ count: graph, pieces, rowsOf }: HeldGraph) => {
    const commits =
      head === undefined || head.kind === 'unborn' ? [] : [head.commit];
    const [row] = rowsOf(commits).values();
    const end = row === undefined ? 0 : row + ROWS_AROUND_HEAD;
    joinPieces(pieces, end).forEach((piece) =>
      post({ kind: 'rows', graph, piece }),
    );
  };
  /** Gives texts by the rows of a graph, from the top. */
  const byRow = (
    { rowsOf }: HeldGraph,
    texts: ReadonlyMap<Sha, CommitText>,
  ): readonly (readonly [number, CommitText])[] =>
    [...rowsOf([...texts.keys()])]
      .flatMap(([commit, row]) => {
        const text = texts.get(commit);
        return text === undefined ? [] : [[row, text] as const];
      })
      .sort(([one], [other]) => one - other);

  const tellSelection = ({ count: graph, rowsOf }: HeldGraph) => {
    const found = rowsOf(selected);
    const rows = [...found.values()].sort((one, other) => one - other);
    const gone = selected.length - rows.length;
    const text = JSON.stringify([rows, gone]);
    if (text !== told.selection) {
      told = { ...told, selection: text };
      post({ kind: 'selection', graph, rows, gone });
    }
  };
  const tellOwn = (graph: HeldGraph) => {
    const rows =
      head === undefined ? [] : ownRows(graph, head, LIMITS.rowsNamedMax);
    const text = rows.join();
    if (text !== told.own) {
      told = { ...told, own: text };
      post({ kind: 'own', graph: graph.count, rows });
    }
  };
  const place = (graph: HeldGraph) => {
    shown = graph;
    holding = undefined;
    post({ kind: 'place', graph: graph.count });
  };
  /** Gives the commit that the page holds where it is, when the next graph has it: the open one, or else the first in sight. */
  const held = (): Sha | undefined => {
    const { commits, isTop } = seen;
    const inSight = [
      ...commits.filter((one) => one === open),
      ...(isTop ? [] : commits),
    ];
    const reached =
      shown && starts && reachedFrom(shown, starts, inSight, isFirstParentOnly);
    return (reached ?? inSight)[0];
  };
  /**
   * Tells whether the page can show a graph: it has the commit that is held, and from there on more rows than were in sight, by
   * a margin. With fewer the browser would not scroll so far, and the commit would stand lower than before.
   */
  const isReady = ({ rowsOf, size }: HeldGraph) => {
    holding ??= { commit: held() };
    const { commit } = holding;
    if (commit === undefined) {
      return true;
    }
    const row = rowsOf([commit]).get(commit);
    const { commits } = seen;
    const below = commits.length - commits.indexOf(commit);
    return row !== undefined && row + below + POLICY.rowsBelowSight < size();
  };
  /** Tells what a page needs beside the rows; a graph that is not shown yet waits for its place. */
  const follow = (graph: HeldGraph, isWhole: boolean) => {
    tellOwn(graph);
    if (graph !== shown) {
      if (!isWhole && !isReady(graph)) {
        return;
      }
      place(graph);
    }
    tellSelection(graph);
  };
  return {
    onPiece: (piece, known) => {
      if (piece.firstRow === 0 || latest === undefined) {
        latest = createHeldGraph(nextCount());
        begin();
      }
      latest.add(piece);
      const texts = known && textRuns(byRow(latest, known));
      post({
        kind: 'rows',
        graph: latest.count,
        piece,
        ...(texts && { texts }),
      });
      follow(latest, false);
    },
    onEnd: () => {
      if (latest !== undefined) {
        follow(latest, true);
        whole = latest;
      }
    },
    onFail: () => {
      if (whole === undefined || latest === whole) {
        return;
      }
      latest = whole;
      begin();
      if (shown === whole) {
        tellOwn(whole);
      } else {
        tellRows(whole);
        tellOwn(whole);
        place(whole);
      }
      tellSelection(whole);
    },
    onHead: (next) => {
      head = next;
      if (latest !== undefined) {
        tellOwn(latest);
      }
    },
    onStarts: (next) => {
      starts = next;
      holding = undefined;
    },
    onForm: (next) => {
      isFirstParentOnly = next;
      holding = undefined;
    },
    tellAgain: () => {
      if (shown === undefined || latest === undefined) {
        return;
      }
      begin();
      tellFirstRows(shown);
      tellOwn(shown);
      place(shown);
      tellSelection(shown);
      if (latest !== shown) {
        begin();
        tellRows(latest);
        follow(latest, false);
      }
    },
    shown: () => shown,
    latest: () => latest,
    see: (first, last) => {
      const commits = shown?.commits(first, last + 1) ?? [];
      seen = { commits, isTop: first === 0 };
      holding = undefined;
    },
    open: (row) => {
      open = row?.commit;
      holding = undefined;
    },
    select: (rows) => {
      selected = rows.map(({ commit }) => commit);
      // The page knows where they are.
      const at = [...(shown?.rowsOf(selected).values() ?? [])];
      const text = JSON.stringify([at.sort((one, other) => one - other), 0]);
      told = { ...told, selection: text };
    },
  };
}
