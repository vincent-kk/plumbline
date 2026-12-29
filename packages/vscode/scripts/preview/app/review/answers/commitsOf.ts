import type { PullCommit } from '@plumbline/core/features/pull-request/diff';
import type { MadeUpPull } from '../madeUpPull';

const DAY_SECONDS = 86_400;

/** Tells of the commits of a made-up pull request what git tells, the oldest first. */
export const commitsOf = (
  { commits }: Pick<MadeUpPull, 'commits'>,
  nowSeconds: number,
): readonly PullCommit[] =>
  commits
    .map(({ author, days, id, title }) => ({
      ...{ id, author, title, authorTime: nowSeconds - days * DAY_SECONDS },
    }))
    .toReversed();
