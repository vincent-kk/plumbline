import type { RepoChange } from '@plumbline/core/tools/repo';

/** What a test in a real window reads of one document. */
export interface DocumentSnapshot {
  /** The document's URI as text. */
  readonly uri: string;
  /** Where the answer's table came from, or `undefined` without an answer. */
  readonly source: string | undefined;
  /** The text drawn at the line end, or `undefined` when none is drawn. */
  readonly lineEndText: string | undefined;
  /** Ranges the last call for the line end of the document passed: at most one, and none beside the column of commits. */
  readonly decorations: number;
  /** The status the list of the status bar tells of the document, if any; the item turns only once a wait is long. */
  readonly status: string | undefined;
  /** The ignore file note its answer shows when it has no status. */
  readonly note: string | undefined;
  /** The codicon of that status, or of the note. */
  readonly statusIcon?: string;
  /** Milliseconds from the first refresh to the first line-end text. */
  readonly firstTextMs: number | undefined;
  /** The `HEAD` of the document's answer. */
  readonly head?: string;
  /** The decorated line, counted from 0. */
  readonly lineEnd?: number;
  /** The answer's groups as `<final line>+<count>:<short id>`, for a failing test's message. */
  readonly lineCommits?: string;
  /** Lines the running blame has streamed so far, or `undefined` when none runs. */
  readonly arrivedLines?: number;
  /** Ranges per age band that whole-file blame drew last, newest first, then of uncommitted lines; `undefined` while it is off. */
  readonly fileBlame: { readonly bands: readonly number[] } | undefined;
  /**
   * Where the column of commits was drawn last, as `[start, end]`, lines counted from 0, and how many lines tell of a commit;
   * `undefined` without the column.
   */
  readonly commitColumn:
    | {
        readonly lines: ReadonlyArray<readonly [number, number]>;
        readonly commits: number;
      }
    | undefined;
}

/** The state of the blame that a test in a real window reads. */
export interface BlameSnapshot {
  readonly documents: readonly DocumentSnapshot[];
  /** Watch changes received since activation. */
  readonly watchChanges: number;
  /** The last watch change, for a test that checks its flags. */
  readonly lastChange: RepoChange | undefined;
  /** Rechecks started, as `<document uri> <HEAD>`, in order. */
  readonly rechecks: readonly string[];
  /** Blame work running and waiting, and work cancelled because it piled up. */
  readonly scheduler: {
    readonly running: number;
    readonly waiting: number;
    readonly piledUp: number;
  };
  /** Refreshes started and settled, and the errors of those that threw. */
  readonly refreshes: {
    readonly started: number;
    readonly settled: number;
    readonly failed: readonly string[];
  };
}
