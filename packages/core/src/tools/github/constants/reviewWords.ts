import type { PullReview } from '../types/pullRequests';

/** GitHub's words for the decision of the reviewers. */
export const DECISIONS: ReadonlyMap<unknown, PullReview['decision']> = new Map([
  ['APPROVED', 'approved'],
  ['CHANGES_REQUESTED', 'changes-requested'],
  ['REVIEW_REQUIRED', 'review-required'],
]);

/** GitHub's words for the checks of the last commit. */
export const CHECKS: ReadonlyMap<unknown, PullReview['checks']> = new Map([
  ['SUCCESS', 'passed'],
  ['FAILURE', 'failed'],
  ['ERROR', 'failed'],
  ['PENDING', 'pending'],
  ['EXPECTED', 'pending'],
]);

/** The fields that `readPullReview` reads. */
export const REVIEW_FIELDS = {
  decision: 'reviewDecision',
  checks:
    'commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }',
} as const;
