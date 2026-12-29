import type { Unsent } from '../../types/unsent';
import { countUnsent } from './countUnsent';

/** Tells whether no work of the user waits, and there is no review of which nobody knows whether it arrived. */
export const isSettled = (unsent: Unsent): boolean =>
  unsent.attempts.length === 0 && countUnsent(unsent) === 0;
