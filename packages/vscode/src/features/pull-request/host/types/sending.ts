import type { PullDiff } from '@plumbline/core/features/pull-request/diff';
import type { OpenedPull } from '@plumbline/core/tools/github';
import type { OwnWork } from '../lib/unsent/createOwnWork';
import type { OpenPull } from '../lib/state/createOpenPull';
import type { OpenState } from './review';
import type { ReviewDependencies } from './reviewDependencies';

/** A pull request whose commits are read, so that something of it can be sent. */
export type ReadPull = OpenState & {
  readonly diff: PullDiff;
  readonly opened: OpenedPull;
};

/** What a review is sent with. */
export interface SendingParts {
  readonly deps: Pick<
    ReviewDependencies,
    'mayWrite' | 'nowSeconds' | 'openWriting'
  >;
  /** What waits, and where it is noted what becomes of it. */
  readonly work: Pick<OwnWork, 'nameOf' | 'note' | 'reread' | 'waiting'>;
  /** Takes what arrived into what the window knows. */
  readonly learn: OpenPull['learn'];
}
