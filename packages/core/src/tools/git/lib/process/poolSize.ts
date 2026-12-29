/** Upper bound of concurrent git processes (card `git-6`). */
const MAX_POOL_SIZE = 8;
/**
 * The least without a setting, however few processors there are. `mostForOne` leaves a repository three of them: two files
 * that take long are read on when they are out of sight, and the one that the user opens next needs another, or it waits
 * until they are through.
 */
const USUAL_LEAST = 4;

/**
 * Chooses how many git processes may run at once: the processor count, from 4 to 8,
 * and lowered further by the `plumbline.git.maxProcesses` setting.
 *
 * @param processorCount - Processors available to the extension host, such as
 *   `os.availableParallelism()`.
 * @param configured - The setting's value; `undefined` when unset. Values outside
 *   1 to 8 are clamped, fractions are rounded down, and a value that is not a finite
 *   number counts as unset.
 * @returns An integer from 1 to 8, below 4 by the setting alone; a processor count that is not finite counts as few.
 */
export function poolSize(processorCount: number, configured?: number): number {
  const limit =
    configured === undefined || !Number.isFinite(configured)
      ? MAX_POOL_SIZE
      : Math.floor(configured);
  const processors = Number.isFinite(processorCount)
    ? Math.floor(processorCount)
    : USUAL_LEAST;
  return Math.max(
    1,
    Math.min(Math.max(processors, USUAL_LEAST), MAX_POOL_SIZE, limit),
  );
}

/** The part of the processes that is left to the others: one of four, and one in any case. */
const LEFT_TO_OTHERS = 4;

/**
 * Tells how many of the processes one repository may have: a git that hangs there, as on a network disk that is
 * gone, would else keep every other repository waiting too. Most windows have one repository, so it is much.
 */
export const mostForOne = (size: number): number =>
  Math.max(1, size - Math.max(1, Math.floor(size / LEFT_TO_OTHERS)));
