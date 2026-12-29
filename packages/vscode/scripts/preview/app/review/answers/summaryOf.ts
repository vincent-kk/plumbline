import type { PullSummary } from '@plumbline/core/tools/github';
import type { MadeUpPull } from '../madeUpPull';

const DAY_SECONDS = 86_400;

/** Tells of a made-up pull request what a list of GitHub tells. */
export const summaryOf = (
  { author, days, number, title }: MadeUpPull,
  nowSeconds: number,
): PullSummary => ({
  ...{ number, title, author },
  updatedAt: nowSeconds - days * DAY_SECONDS,
});
