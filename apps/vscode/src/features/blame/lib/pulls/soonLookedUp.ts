import type { PullTrace } from '@plumbline/core/tools/pr-trace';

/**
 * Gives the trace to show for a commit whose lookup begins in a moment, for a view that cannot be
 * drawn again then.
 * @param trace - What is known now.
 */
export function soonLookedUp(trace: PullTrace | undefined): PullTrace {
  const isKnown =
    trace?.grade !== undefined ||
    (trace?.circumstance !== undefined &&
      trace.circumstance !== 'not-looked-up');
  return trace !== undefined && isKnown
    ? trace
    : { isStored: false, ...trace, circumstance: 'looking-up' };
}
