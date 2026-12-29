import { SIDE_BYTES_MAX } from '#core/features/pull-request/diff/constants/comments';
import type { Unjudged } from '#core/features/pull-request/diff/types/commentVerdict';

/** What a reading failed for. */
export type Failure = Extract<Unjudged, 'size' | 'unread'>;

/**
 * Tells what keeps a file from being read.
 * @param sizes - The bytes of its sides; `NaN` for a content that is not there.
 */
export function obstacleOf(sizes: readonly number[]): Failure | undefined {
  if (sizes.some(Number.isNaN)) {
    return 'unread';
  }
  return sizes.some((size) => size > SIDE_BYTES_MAX) ? 'size' : undefined;
}
