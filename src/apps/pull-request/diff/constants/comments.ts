/** The endings of the languages that the compiler reads. No setting speaks of them. */
export const COMPILER_ENDINGS: ReadonlySet<string> = new Set([
  ...['.ts', '.tsx', '.mts', '.cts'],
  ...['.js', '.jsx', '.mjs', '.cjs'],
]);

/** The most that either side of a file may hold. */
export const SIDE_BYTES_MAX = 1024 * 1024;

/** How many files are judged at once for a call that nobody waits for. */
export const BACKGROUND_JOBS = 4;

/** How much one call of git reads of files that are judged together. All of it is in memory at once. */
export const PORTION_LIMITS = {
  files: 100,
  /** Of both sides. */
  bytes: 8 * 1024 * 1024,
  /** The command line of Windows ends at 32,767, and the path of git and its options are in there too. */
  pathLetters: 16_000,
} as const;

/** Verdicts that are remembered; each is a few numbers. */
export const VERDICTS_MAX = 5000;

export const THREAD_LIMITS = {
  /** Without a question for so long the thread ends and gives its memory back. */
  idleMs: 60_000,
  /** One answer may take so long. */
  answerMs: 15_000,
  /** After so many deaths and answers that did not come no other thread is started. */
  failures: 3,
  memoryMb: 512,
  /** For what a file needs only while it is read. More of it makes nothing faster and is given back late. */
  youngMemoryMb: 16,
} as const;
