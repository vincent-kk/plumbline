import type { Confirmation } from '../../types/confirmation';
import { oneLine } from './utils/oneLine';

/**
 * Asks before a step is stopped by force. After a rebase git does not know which commit it was at, and would
 * go on with the next one.
 */
export const STOP_QUESTION: Confirmation<never, never> = {
  title: 'Stop this step by force?',
  changes: oneLine(
    'git may be left in the middle of it',
    'If that is a rebase, abort it afterwards',
  ),
  options: [],
  action: 'Stop',
  isHard: true,
};
