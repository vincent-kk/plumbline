import type { PullRequestRef } from '../types/pulls';

/** GitHub's words for the state of a pull request. */
export const PULL_STATES: ReadonlyMap<unknown, PullRequestRef['state']> =
  new Map([
    ['OPEN', 'open'],
    ['CLOSED', 'closed'],
    ['MERGED', 'merged'],
  ]);
