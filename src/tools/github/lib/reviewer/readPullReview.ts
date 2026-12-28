import { CHECKS, DECISIONS } from '../../constants/reviewWords';
import type { PullReview } from '../../types/pullRequests';

/**
 * Reads what the reviewers and the checks of a pull request say; a word that GitHub adds later counts as nothing.
 * @param areChecksRefused - The token may not see them, which must not pass for a pull request without checks.
 */
export function readPullReview(
  pull: object,
  areChecksRefused: boolean,
): PullReview {
  const { reviewDecision, commits } = pull as {
    reviewDecision?: unknown;
    commits?: {
      nodes?: readonly {
        commit?: { statusCheckRollup?: { state?: unknown } | null };
      }[];
    } | null;
  };
  const decision = DECISIONS.get(reviewDecision);
  const state = commits?.nodes?.[0]?.commit?.statusCheckRollup?.state;
  const checks = areChecksRefused ? 'unknown' : CHECKS.get(state);
  return { ...(decision && { decision }), ...(checks && { checks }) };
}
