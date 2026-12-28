import type { PullRequests } from '@tools/pull-words';
import type { Circumstance, PullTrace } from '@tools/pr-trace';
import type { Sha } from '@tools/git';
import type { RepoWorktree } from '@tools/repo';
import { POLICY } from '../../constants/policy';
import type { HostMessage, RowPull } from '../../types/hostMessage';
import type { HeldGraph, HeldRow } from '../graph/createHeldGraph';
import type { VisibleRows } from './createRowTexts';
import { rowPullOf } from './rowPullOf';

/** Tells the page the pull requests of the rows it shows. */
export interface RowPulls {
  /** Call it with the rows whenever they change. */
  show(rows: VisibleRows): void;
  /** Tells all that is known again, to a page that was made anew. */
  tellAgain(): void;
  /** Has nothing looked up any more, until rows are shown again. */
  rest(): void;
  dispose(): void;
}

/**
 * What is still to come for a commit without a confirmed answer: `waiting` for one that is on its way, `open` for a
 * question that nobody asked, `failed` for one that can be asked again, `final` for nothing. A circumstance that is
 * added does not compile without a word here; taken for the last one it would never be asked about again.
 */
const PROSPECT: Readonly<
  Record<Circumstance, 'waiting' | 'open' | 'failed' | 'final'>
> = {
  'looking-up': 'waiting',
  'not-looked-up': 'open',
  unreachable: 'failed',
  'auth-required': 'failed',
  'not-on-remote': 'final',
  'remote-undecided': 'final',
  'host-undecided': 'final',
  'unsupported-host': 'final',
};

/** Tells whether GitHub is still to answer, or to be asked, about a commit; a local number is no answer. */
const isOpen = (trace: PullTrace | undefined) => {
  const { circumstance, grade } = trace ?? {};
  return circumstance === undefined
    ? grade === undefined
    : (grade ?? 'unconfirmed') === 'unconfirmed' &&
        PROSPECT[circumstance] !== 'final';
};
/** Tells whether an answer is on its way. */
const isWaiting = (trace: PullTrace | undefined) =>
  trace === undefined ||
  (trace.circumstance !== undefined &&
    PROSPECT[trace.circumstance] === 'waiting');
/** Tells whether a commit was asked about, or placed, in vain. */
const hasFailed = (trace: PullTrace | undefined) =>
  trace !== undefined &&
  (trace.circumstance === undefined ||
    PROSPECT[trace.circumstance] === 'failed');

/**
 * Creates it. What is known is told at once. Once the rows rest GitHub is asked about the first of those
 * that are open, and about the next when all of these have an end; for all others stored answers are read.
 * Those that failed go last and stay asked for: the tracer knows when they may be tried again.
 * @param view - Names the page to the tracer.
 * @param hasColumn - Tells whether the page shows them. While it does not, GitHub is asked about none; what is stored is
 *   told all the same, since a merge has the title of its own.
 */
export function createRowPulls(
  pullRequests: PullRequests,
  worktree: RepoWorktree,
  view: string,
  post: (message: HostMessage) => void,
  hasColumn: () => boolean,
): RowPulls {
  let shown: VisibleRows | undefined;
  let timer: NodeJS.Timeout | undefined;
  let isResting = false;
  /** What was told of each row of the graph on the screen, as text to compare. */
  let told = { graph: 0, rows: new Map<number, string>() };
  let watched = '';
  /** What GitHub is asked about now. */
  let asked: readonly Sha[] = [];
  /** Many changes come in a row, and each of them is about the whole worktree. */
  let changed: NodeJS.Timeout | undefined;

  const commitOf = (graph: HeldGraph, row: number) => {
    const held = graph.row(row);
    return held === undefined || held.isStash ? undefined : held;
  };
  const commitsShown = ({ graph, first, last }: VisibleRows) => {
    const found: { readonly row: number; readonly held: HeldRow }[] = [];
    for (let row = first; row <= last; row++) {
      const held = commitOf(graph, row);
      if (held !== undefined) {
        found.push({ row, held });
      }
    }
    return found;
  };
  const traceOf = (commit: Sha) => pullRequests.get(worktree, commit);
  const tell = (rows: VisibleRows) => {
    const { graph } = rows;
    if (told.graph !== graph.count) {
      told = { graph: graph.count, rows: new Map() };
    }
    const pulls: RowPull[] = [];
    for (const { row, held } of commitsShown(rows)) {
      const next = rowPullOf(row, traceOf(held.commit));
      const text = JSON.stringify(next);
      if (next !== undefined && told.rows.get(row) !== text) {
        told.rows.set(row, text);
        pulls.push(next);
      }
    }
    if (pulls.length > 0) {
      post({ kind: 'pulls', graph: graph.count, pulls });
    }
  };
  const watch = (rows: VisibleRows) => {
    if (asked.some((commit) => isWaiting(traceOf(commit)))) {
      return;
    }
    const all = commitsShown(rows).map(({ held }) => held.commit);
    const mayAsk = hasColumn() && pullRequests.mayLookUp();
    const open = mayAsk ? all.filter((commit) => isOpen(traceOf(commit))) : [];
    const failed = open.filter((commit) => hasFailed(traceOf(commit)));
    const others = open.filter((commit) => !failed.includes(commit));
    asked = [...others, ...failed].slice(0, POLICY.lookUpsMax);
    const isAsked = new Set(asked);
    const knownOnly = all.filter((commit) => !isAsked.has(commit));
    const text = JSON.stringify([asked, knownOnly]);
    if (text !== watched) {
      watched = text;
      pullRequests.watch(view, worktree, asked, { knownOnly });
    }
  };
  const rest = () => {
    clearTimeout(timer);
    isResting = false;
    shown = undefined;
    if (watched !== '') {
      watched = '';
      pullRequests.unwatch(view);
    }
  };
  const listening = pullRequests.onChange((wt) => {
    if (shown === undefined || wt.gitDir !== worktree.gitDir) {
      return;
    }
    changed ??= setTimeout(() => {
      changed = undefined;
      if (shown !== undefined) {
        tell(shown);
        if (isResting) {
          watch(shown);
        }
      }
    }, 0);
  });
  return {
    show: (rows) => {
      shown = rows;
      isResting = false;
      tell(rows);
      clearTimeout(timer);
      timer = setTimeout(() => {
        isResting = true;
        // Those that failed may be tried again by now.
        asked = [];
        watched = '';
        watch(rows);
      }, POLICY.lookUpDelayMs);
    },
    tellAgain: () => {
      told = { graph: 0, rows: new Map() };
      if (shown !== undefined) {
        tell(shown);
      }
    },
    rest,
    dispose: () => {
      rest();
      listening.dispose();
    },
  };
}
