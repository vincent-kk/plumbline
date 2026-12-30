import {
  createGraphReader,
  readDistance,
  readGraphChanges,
  type GraphRequest,
} from '@plumbline/features/graph/data';
import { GIT_ERROR } from '@plumbline/tools/git';
import { listRemotes } from '@plumbline/tools/github';
import {
  hasCommitGraph,
  type RepoChange,
  type RepoWorktree,
} from '@plumbline/tools/repo';
import type { HostDeps } from '../../types/hostDeps';
import type { GraphState, HostMessage } from '../../types/hostMessage';
import { createRowTeller, type RowTeller } from '../graph/createRowTeller';
import {
  createBranchesTeller,
  type BranchesTeller,
} from './createBranchesTeller';
import { createRefsTeller, type RefsTeller } from './createRefsTeller';
import { createUndoTeller } from './createUndoTeller';
import { createWorkReader } from './createWorkReader';
import type { GoneBranches } from '../runs/learnGone';
import { isStillGone } from './isStillGone';
import { joinChanges, NO_CHANGE, type Due } from './joinChanges';

/** Keeps the graph of a repository on a page up to date while that is seen. */
export interface Reading {
  readonly rows: Pick<RowTeller, 'shown' | 'see' | 'open' | 'select'>;
  readonly refs: Pick<RefsTeller, 'told'>;
  readonly branches: Pick<BranchesTeller, 'told'>;
  /** Shows another choice of rows; of several in a row only the last is read to its end. */
  choose(request: GraphRequest): void;
  /** Reads all of it again. */
  refresh(): void;
  /** Reads the references again, and the rows only when these lead elsewhere. */
  check(): void;
  /**
   * Counts what is not committed again, which no watch tells of: after a file was saved, and when the
   * user comes back to the window. Call it as often as that happens.
   */
  workChanged(): void;
  /** Says whether the page is seen. While it is not, nothing is read. */
  setVisible(isVisible: boolean): void;
  /** Tells everything again to a page that was made anew, without a call of git. */
  tellAgain(): void;
  dispose(): void;
}

/** What is known of the reads. */
interface ReadState {
  readonly reading: GraphState['reading'];
  readonly error?: GraphState['error'];
  readonly isUnindexed: boolean;
  readonly isWatchLost: boolean;
}

/**
 * Creates it. It reads nothing until the page is seen.
 * @param gone - The branches that their remotes have no more, to which nothing is counted.
 */
export function createReading(
  { actions, runner, watch, nowSeconds, nextNumber }: HostDeps,
  worktree: RepoWorktree,
  first: GraphRequest,
  post: (message: HostMessage) => void,
  gone: GoneBranches = new Map(),
): Reading {
  const rows = createRowTeller(post, nextNumber);
  const refs = createRefsTeller(post);
  const branches = createBranchesTeller(post);
  const undo = createUndoTeller(actions, worktree, post);
  const ended = new AbortController();
  const { signal } = ended;
  let request = first;
  let isVisible = false;
  let due: Due | undefined = 'all';
  /** Counts the reads; only the last one tells how it ended. */
  let turn = 0;
  let isReading = false;
  /** The git folder went away, and the watch ended with it. */
  let isGone = false;
  /** Counts the reads of what is told with the references. */
  let besides = 0;
  /** The remotes and the distance may be others. */
  let isBesideDue = true;
  let state: ReadState = {
    ...{ reading: 'reading', isUnindexed: false, isWatchLost: false },
  };
  let toldState = '';
  let work: Extract<HostMessage, { kind: 'changes' }> | undefined;

  const tellState = (more: Partial<ReadState> = {}) => {
    state = { ...state, ...more };
    const { error, isUnindexed, isWatchLost, reading } = state;
    const graph = rows.latest();
    const told: GraphState = {
      ...{ reading, rows: graph?.size() ?? 0 },
      ...(error && { error }),
      ...(graph?.isCut() && { isCut: true }),
      ...(isUnindexed && { isUnindexed }),
      ...(isWatchLost && { isWatchLost }),
    };
    const text = JSON.stringify([graph?.count, told]);
    if (text !== toldState) {
      toldState = text;
      post({ kind: 'state', graph: graph?.count ?? 0, state: told });
    }
  };
  const reader = createGraphReader(
    { runner, nowSeconds },
    {
      onFound: branches.onFound,
      onRefs: (chosen) => {
        refs.onRefs(chosen);
        rows.onHead(chosen.refs.head);
        rows.onStarts(chosen.starts);
        undo.onHead(chosen.refs.head);
      },
      onPiece: (piece, texts) => {
        rows.onPiece(piece, texts);
        tellState();
      },
    },
  );
  const workReader = createWorkReader(async () => {
    const read = await readGraphChanges(runner, worktree, signal);
    const next = read.ok
      ? { kind: 'changes' as const, changes: read.value }
      : undefined;
    const isOther = JSON.stringify(next) !== JSON.stringify(work);
    if (next !== undefined && isOther && !signal.aborted) {
      work = next;
      post(next);
    }
  });
  /** Reads what is told with the references and does not hold them up. */
  const readBeside = async () => {
    const mine = (besides += 1);
    /** What a later one found, or is about to find, is newer. */
    const isLate = () => signal.aborted || mine !== besides;
    const remotes = await listRemotes(runner, worktree, signal);
    if (isLate()) {
      return;
    }
    if (remotes.ok) {
      refs.onRemotes(remotes.value);
    }
    const { head, branches } = refs.told()?.refs ?? {};
    const own =
      head?.kind === 'branch'
        ? branches?.find(({ name }) => name === head.name)
        : undefined;
    const follows = own?.upstream?.ref;
    const isGone =
      follows !== undefined &&
      (await isStillGone(runner, worktree, gone, follows, signal));
    const distance =
      own === undefined || follows === undefined || isGone
        ? undefined
        : await readDistance(runner, worktree, own.commit, follows, signal);
    if (!isLate()) {
      refs.onDistance(distance, isGone ? follows : undefined);
    }
  };
  const read = async () => {
    const change = due;
    if (!isVisible || change === undefined || signal.aborted) {
      return;
    }
    const mine = (turn += 1);
    isReading = true;
    tellState({ reading: 'reading', error: undefined });
    // The other views say so too, and what another git answers could be read wrong.
    const git = await runner.version();
    if (mine !== turn || signal.aborted) {
      return;
    }
    if (git.ok) {
      // Not before: without an answer, or overtaken by another read, this one reads nothing of the change.
      due = undefined;
    }
    const all = change === 'all' ? undefined : change;
    // Where a shallow clone ends decides what the counts are, too.
    isBesideDue ||=
      all === undefined ||
      [all.refs, all.head, all.shallow, all.grafts].some(Boolean);
    rows.onForm(request.firstParentOnly);
    const [end, isIndexed] = await Promise.all([
      git.ok ? reader.read(request, all) : git,
      hasCommitGraph(worktree),
    ]);
    const isCancelled = !end.ok && end.error.kind === GIT_ERROR.cancelled;
    if (mine !== turn || isCancelled || signal.aborted) {
      return;
    }
    isReading = false;
    if (end.ok) {
      rows.onEnd();
      if (isGone) {
        isGone = false;
        watching.dispose();
        watching = follow();
        // Nobody heard of what changed during this read.
        ask({ ...NO_CHANGE, head: true, refs: true });
        return;
      }
    } else {
      rows.onFail();
      // Nobody else asks for it when nothing changes: it is tried again when the user comes back.
      due = 'all';
    }
    tellState({
      ...(end.ok
        ? { reading: 'whole' }
        : { reading: 'failed', error: end.error.kind }),
      isUnindexed: !isIndexed,
    });
    if (isBesideDue) {
      isBesideDue = false;
      await readBeside();
    }
  };
  const ask = (more: Due) => {
    due = joinChanges(due, more);
    void read();
  };
  const askWork = () => {
    if (isVisible) {
      workReader.ask();
    }
  };
  const follow = () => {
    const hear = (change: RepoChange) => {
      tellState({ isWatchLost: change.stopped });
      const { gone, grafts, head, refs: isRefs, shallow } = change;
      isGone ||= gone;
      if (gone || grafts || head || isRefs || shallow) {
        ask(change);
        askWork();
      }
    };
    return watch(worktree, hear, askWork);
  };
  let watching = follow();
  return {
    ...{ rows, refs, branches },
    choose: (next) => {
      request = next;
      ask(NO_CHANGE);
    },
    refresh: () => {
      ask('all');
      askWork();
    },
    check: () => ask({ ...NO_CHANGE, head: true, refs: true }),
    workChanged: () => {
      if (isVisible) {
        // Something is due after a failure, which can be over by now, and while git is asked for its version.
        void read();
        if (!isGone) {
          watching.check();
        }
        workReader.ask();
      }
    },
    setVisible: (next) => {
      if (next === isVisible) {
        return;
      }
      isVisible = next;
      if (!next) {
        workReader.rest();
        if (isReading) {
          // What was not read to its end is read again.
          turn += 1;
          reader.dispose();
          isReading = false;
          due = joinChanges(due, NO_CHANGE);
        }
        return;
      }
      void read();
      // No watch tells that a merge stopped, or of what a silent one did not hear.
      workReader.ask();
      watching.check();
    },
    tellAgain: () => {
      refs.tellAgain();
      branches.tellAgain();
      undo.tellAgain();
      rows.tellAgain();
      toldState = '';
      tellState();
      if (work !== undefined) {
        post(work);
      }
    },
    dispose: () => {
      ended.abort();
      workReader.rest();
      watching.dispose();
      reader.dispose();
    },
  };
}
