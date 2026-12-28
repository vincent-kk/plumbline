/** A time in which something is not tried again. */
export interface Wait {
  /** In Unix seconds. */
  readonly until: number;
  /** How long it was from its beginning. */
  readonly seconds: number;
}

/** Begins one. */
export const waitFor = (seconds: number, now: number): Wait => ({
  until: now + seconds,
  seconds,
});

/**
 * Gives what is left of a wait.
 * @returns The wait, or `undefined` once it is over. More than its whole length is never left: the clock of the
 *   computer was set back then, and it counts from now.
 */
export function waitLeft(
  wait: Wait | undefined,
  now: number,
): Wait | undefined {
  if (wait === undefined || now >= wait.until) {
    return undefined;
  }
  return wait.until - now > wait.seconds ? waitFor(wait.seconds, now) : wait;
}
