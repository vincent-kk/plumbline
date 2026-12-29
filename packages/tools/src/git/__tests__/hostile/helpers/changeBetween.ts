import type { BlameObservation } from './blameObservation';

/** How a control run changed: the strongest difference between two observations. */
export type Change = 'none' | 'bytes' | 'mapping' | 'error';

/**
 * @returns `error` when either run failed, `mapping` when the line-to-commit mapping
 *   differs, `bytes` when only the output bytes differ, otherwise `none`.
 */
export function changeBetween(
  before: BlameObservation,
  after: BlameObservation,
): Change {
  if ('error' in before || 'error' in after) {
    return 'error';
  }
  if (before.mapping !== after.mapping) {
    return 'mapping';
  }
  return before.sha1 === after.sha1 ? 'none' : 'bytes';
}
