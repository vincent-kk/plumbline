import { setTimeout } from 'node:timers/promises';
import {
  GIT_ERROR,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
} from '@plumbline/tools/git';
import type {
  GraphListener,
  GraphReader,
  GraphRequest,
} from '../../types/graphReader';
import type { GraphRefs } from '../../types/graphRefs';
import { FIRST_REST_MS } from '../../constants/pieces';
import type { GraphPiece } from '../../types/graphRows';
import { chooseRefs } from '../refs/chooseRefs';
import { readGraphRefs } from '../refs/readGraphRefs';
import { readGraphRows } from '../rows/readGraphRows';
import { readFirstTexts } from '../texts/readFirstTexts';
import { readTextsAround } from '../texts/readTextsAround';

const CANCELLED = { ok: false, error: { kind: GIT_ERROR.cancelled } } as const;

/** Rows that are being read. */
interface RunningRows {
  readonly text: string;
  readonly controller: AbortController;
  readonly ended: Promise<Result<undefined, GitError>>;
}

/** References that are being read. */
interface Listing {
  readonly controller: AbortController;
  readonly ended: Promise<Result<GraphRefs, GitError>>;
  /** A change came meanwhile, so that they are told but not remembered. */
  isOutdated: boolean;
}

/**
 * Creates what keeps the data of one graph up to date. It remembers the references and at which
 * commits the rows begin, and reads the rows again only when that differs.
 */
export function createGraphReader(
  deps: {
    readonly runner: GitRunner;
    /** Gives the time in Unix seconds, for the age of a branch. */
    readonly nowSeconds: () => number;
  },
  listener: GraphListener,
): GraphReader {
  /** Ends a read that waits for its turn, once a newer one came. */
  let asking = new AbortController();
  /** Counts the times it was disposed; a read of an earlier one tells nothing more. */
  let lives = 0;
  /** The rows that are read now, for the starts and the order in `text`. */
  let running: RunningRows | undefined;
  let place: string | undefined;
  /** The references that are read now. */
  let listing: Listing | undefined;
  /** What was asked for last. */
  let latest: GraphRequest | undefined;
  /** What git said last; missing when it may say something else now. */
  let refs: GraphRefs | undefined;
  /** What was told, as text to compare; missing when it has to be told again. */
  let toldRefs: string | undefined;
  /** All of them as they were told last. */
  let toldFound: GraphRefs | undefined;
  let toldRows: string | undefined;
  /** Whether any piece was told. */
  let hasTold = false;

  const endRows = () => {
    running?.controller.abort();
    running = undefined;
  };

  /** Ends the read of references, and lets the next one begin without waiting for it. */
  const endListing = () => {
    listing?.controller.abort();
    listing = undefined;
  };

  /** Drops what a change made uncertain, at once: the read that follows may be ended. */
  const forget = (
    { worktree }: GraphRequest,
    change: Parameters<GraphReader['read']>[1],
  ) => {
    const isElsewhere = place !== worktree.gitDir;
    place = worktree.gitDir;
    if (isElsewhere || change === undefined || change.head || change.refs) {
      refs = undefined;
      if (listing !== undefined) {
        listing.isOutdated = true;
      }
    }
    // Asked for anew, or elsewhere, nothing of it counts.
    if (isElsewhere || change === undefined) {
      endListing();
    }
    toldRefs = isElsewhere ? undefined : toldRefs;
    if (
      isElsewhere ||
      change === undefined ||
      change.shallow ||
      change.grafts
    ) {
      toldRows = undefined;
      endRows();
    }
  };

  const readRows = (
    worktree: GraphRequest['worktree'],
    selection: Parameters<typeof readGraphRows>[2],
    text: string,
    head: Sha | undefined,
  ): RunningRows => {
    const controller = new AbortController();
    const { signal } = controller;
    const { runner } = deps;
    const isFirst = !hasTold;
    const reading = isFirst
      ? readFirstTexts(runner, worktree, selection, signal)
      : undefined;
    /** The texts at the top were read, and the first piece went without them. */
    let isTopDue = false;
    const textsOf = async (piece: GraphPiece) => {
      if (reading === undefined || (piece.firstRow > 0 && !isTopDue)) {
        return undefined;
      }
      const around =
        piece.firstRow === 0
          ? await readTextsAround(runner, worktree, piece, head, signal)
          : undefined;
      isTopDue = around !== undefined;
      return around ?? reading;
    };
    let rest = Promise.resolve();
    const tell = async (piece: GraphPiece) => {
      const texts = await textsOf(piece);
      await rest;
      if (!signal.aborted) {
        hasTold = true;
        listener.onPiece(piece, texts);
        rest =
          isFirst && piece.firstRow === 0
            ? setTimeout(FIRST_REST_MS)
            : Promise.resolve();
      }
    };
    // Rows are read on while a piece waits for its texts: the call that reads them may hold the only place for one.
    let telling = Promise.resolve();
    const onPiece = (piece: GraphPiece) => {
      telling = telling.then(() => tell(piece));
      // It is awaited once the rows ended, and must not count as unheard before.
      telling.catch(() => undefined);
    };
    const ended = readGraphRows(runner, worktree, selection, onPiece, {
      signal,
      // Only picked branches are shown without it.
      ...(isFirst &&
        head !== undefined &&
        selection.starts.includes(head) && { reaching: head }),
    })
      .then(async (rows) => {
        await telling;
        return rows;
      })
      // Also when the listener throws, so that the next read begins anew.
      .finally(() => {
        running = running?.controller === controller ? undefined : running;
      })
      .then((rows) => {
        if (signal.aborted) {
          return CANCELLED;
        }
        toldRows = rows.ok ? text : undefined;
        return rows;
      });
    return { text, controller, ended };
  };

  /**
   * Gives the references, or reads them. A read that runs is not ended by a change: changes may
   * come faster than all references can be read. Of the reads that wait for it, the newest reads
   * again what the change made uncertain.
   */
  const currentRefs = async (
    worktree: GraphRequest['worktree'],
    signal: AbortSignal,
  ): Promise<Result<GraphRefs, GitError>> => {
    while (listing !== undefined) {
      await listing.ended;
      if (signal.aborted) {
        return CANCELLED;
      }
    }
    if (refs !== undefined) {
      return { ok: true, value: refs };
    }
    const controller = new AbortController();
    const mine: Listing = {
      controller,
      ended: readGraphRefs(deps.runner, worktree, controller.signal),
      isOutdated: false,
    };
    listing = mine;
    // Also when the runner throws, so that the next read begins anew.
    let read;
    try {
      read = await mine.ended;
    } finally {
      listing = listing === mine ? undefined : listing;
    }
    if (controller.signal.aborted) {
      return CANCELLED;
    }
    refs = read.ok && !mine.isOutdated ? read.value : undefined;
    return read;
  };

  return {
    read: async (request, change) => {
      asking.abort();
      asking = new AbortController();
      const { signal } = asking;
      const life = lives;
      forget(request, change);
      // Rows in another form would only be told until the new ones begin.
      if (
        latest?.order !== request.order ||
        latest.firstParentOnly !== request.firstParentOnly
      ) {
        toldRows = undefined;
        endRows();
      }
      latest = request;
      const read = await currentRefs(request.worktree, signal);
      if (!read.ok) {
        return read;
      }
      const { worktree, choice, order, firstParentOnly } = latest ?? request;
      const chosen = chooseRefs(read.value, choice, deps.nowSeconds());
      const selection = {
        // The order of the starts decides between commits of one time.
        starts: chosen.starts.toSorted(),
        stashes: chosen.refs.stashes.map(({ commit }) => commit),
        order,
        firstParentOnly,
      };
      const rowsText = JSON.stringify(selection);
      const isKnown = rowsText === toldRows;
      // Rows from the same starts go on: changes may come faster than all rows can be read.
      if (!isKnown && running?.text !== rowsText) {
        endRows();
        toldRows = undefined;
        const { head } = chosen.refs;
        running = readRows(
          ...([worktree, selection, rowsText] as const),
          head.kind === 'unborn' ? undefined : head.commit,
        );
      }
      // They are told while git begins with the rows, none of which comes before this returns.
      const refsText = JSON.stringify(chosen);
      try {
        if (refsText !== toldRefs) {
          listener.onRefs(chosen);
          toldRefs = refsText;
        }
        if (read.value !== toldFound && life === lives) {
          listener.onFound?.(read.value);
          toldFound = read.value;
        }
      } catch (error) {
        endRows();
        throw error;
      }
      if (life !== lives) {
        return CANCELLED;
      }
      return isKnown || running === undefined
        ? { ok: true, value: undefined }
        : running.ended;
    },
    dispose: () => {
      lives += 1;
      asking.abort();
      endListing();
      endRows();
    },
  };
}
