/**
 * Policy values of the lens. They are chosen without measurement and may change
 * once real timings exist.
 */
export const POLICY = {
  /** Milliseconds a refresh may run before what has arrived of it is drawn. */
  slowAfterMs: 250,
  /** Milliseconds a user waits before the item of the status bar turns; what is shorter stays unseen. */
  longWaitMs: 1000,
  /** Milliseconds that it turns on after a wait, which may be followed by another one. */
  turnsOnMs: 500,
  /** Milliseconds the cursor rests before the status bar tells of its line; a held key comes again sooner. */
  statusRestMs: 150,
  /** Milliseconds between renders of a progress indication. */
  progressRenderMs: 250,
  /** Milliseconds of editing silence before a blame is requested again. */
  editPauseMs: 1000,
  /**
   * How many times as long as a blame took it is to the next one, from start to start and up to `editPauseMs`, while another
   * program goes on writing the file.
   */
  reloadRestTimes: 5,
  /**
   * Milliseconds after a change that leaves a document clean until it is taken for the saved one; VS Code took up to 48
   * to say that a first letter made it dirty.
   */
  savedStateMs: 100,
  /** Most blame runs at once. */
  maxRunningBlames: 3,
  /**
   * Most background runs (rechecks and marks runs) at once, fewer than all runs: they
   * are never cancelled, so a document's blame would wait behind them (card `bl-13`).
   */
  maxBackgroundBlames: 2,
  /** Milliseconds without a scroll or change before the shown commits are looked up. */
  pullWatchDelayMs: 300,
  /** Milliseconds after which a card is made once more, for what was read too late for it. */
  lateCardMs: 1000,
  /** Milliseconds after which the hover answers with what it has. */
  hoverAnswerMs: 300,
  /** Milliseconds of these that the hover waits for more than the names. */
  hoverLocalReadMs: 150,
  /** Milliseconds in which a hover must come that was asked for in another view. */
  hoverViewMs: 2000,
  /** Lines whose reads are kept for the next hover, the last ones asked for. */
  hoverReadsKept: 16,
  /** Most unfinished blames of hidden documents before the excess is cancelled. */
  maxHiddenBlames: 2,
} as const;
