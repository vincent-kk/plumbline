/** How much is read of commits, and when. */
export const COMMIT_READS = {
  /** Commits whose reads are kept for whoever asks next, the last ones asked for. */
  kept: 16,
  /** Most words of a message that are looked up as ids of commits, each with a git call. */
  namedIdsMax: 4,
  /** Milliseconds the cursor rests on a line before git is asked for more than its blame. */
  restMs: 300,
} as const;
