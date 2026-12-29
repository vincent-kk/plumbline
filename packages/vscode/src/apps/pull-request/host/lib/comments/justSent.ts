import type { PullThread } from '@plumbline/core/tools/github';
import { SENT_STAYS_SECONDS } from '../../constants/sending';

/**
 * Gives the conversations that were sent so lately that an answer of GitHub without them says nothing.
 * @param now - In Unix seconds. A clock that was set back since does not make them stay for longer.
 */
export function justSent(
  threads: readonly PullThread[],
  now: number,
): readonly PullThread[] {
  return threads.filter(
    (one) =>
      'isSent' in one &&
      Math.abs(now - (one.comments[0]?.createdAt ?? 0)) < SENT_STAYS_SECONDS,
  );
}
