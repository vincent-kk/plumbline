/** What a series of readings says of the memory: it goes on growing, it does not, or it is too short to tell. */
export type Verdict = 'grows' | 'fills' | 'steady' | 'too-short';

/** How a memory changed from one round to the next, once its caches were full. */
export interface Growth {
  readonly verdict: Verdict;
  /** Bytes for each round. */
  readonly perRound: number;
  /** The standard error of that; the true value is rarely more than `ERRORS` of them away. */
  readonly error: number;
  /** Bytes for each round; a growth above that would have been noticed. */
  readonly most: number;
}

/** The part of the rounds in which caches fill, which is left out. */
const WARM_UP = 1 / 3;
/** Fewer readings after that tell nothing. */
const LEAST_READINGS = 8;
/** So many standard errors above nothing is no chance. */
const ERRORS = 3;
/** Less for each round is half a megabyte after fifty of them, which nobody notices. */
const LEAST_BYTES = 10_000;
/** What fills up grows by less than this part of its first half in its second one. */
const LEVELLING = 1 / 3;

/** Fits a line through values that are one round apart, and tells how sure its slope is. */
function slopeOf(values: readonly number[]) {
  const { length } = values;
  const middle = (length - 1) / 2;
  const mean = values.reduce((sum, value) => sum + value, 0) / length;
  const spread = values.reduce((sum, _, at) => sum + (at - middle) ** 2, 0);
  const slope =
    values.reduce((sum, value, at) => sum + (at - middle) * (value - mean), 0) /
    spread;
  const missed = values.reduce(
    (sum, value, at) => sum + (value - mean - slope * (at - middle)) ** 2,
    0,
  );
  return { slope, error: Math.sqrt(missed / (length - 2) / spread) };
}

/**
 * Gives the median of the slopes between any two values. One time in which the memory fell moves it hardly, though such a fall
 * turns the line through a half of the readings round.
 */
function steadySlopeOf(values: readonly number[]): number {
  const slopes = values
    .flatMap((value, at) =>
      values.slice(0, at).map((before, from) => (value - before) / (at - from)),
    )
    .sort((a, b) => a - b);
  const middle = slopes.length / 2;
  return (
    ((slopes[Math.ceil(middle) - 1] ?? 0) + (slopes[Math.floor(middle)] ?? 0)) /
    2
  );
}

/**
 * Judges the readings of one run, each taken after a round and after a collection.
 * @param readings - Bytes, in the order of the rounds.
 */
export function judgeGrowth(readings: readonly number[]): Growth {
  const kept = readings.slice(Math.floor(readings.length * WARM_UP));
  if (kept.length < LEAST_READINGS) {
    return { verdict: 'too-short', perRound: 0, error: 0, most: Infinity };
  }
  const { slope: perRound, error } = slopeOf(kept);
  const most = Math.max(0, perRound + ERRORS * error);
  if (perRound < LEAST_BYTES || perRound < ERRORS * error) {
    return { verdict: 'steady', perRound, error, most };
  }
  const half = Math.floor(kept.length / 2);
  const [first, second] = [kept.slice(0, half), kept.slice(-half)].map(
    steadySlopeOf,
  );
  const isLevelling = (second ?? 0) < (first ?? 0) * LEVELLING;
  return {
    verdict: isLevelling ? 'fills' : 'grows',
    ...{ perRound, error, most },
  };
}
