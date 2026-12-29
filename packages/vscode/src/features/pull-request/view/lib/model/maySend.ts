import type { Draft } from '../../types/told';

/**
 * Tells whether a review can be sent. GitHub takes no request for changes without a message, and a comment that says
 * nothing would be a review of nothing.
 * @param unsent - How many ticks and comments wait.
 */
export function maySend(
  { message, verdict }: Omit<Draft, 'turn'>,
  unsent: number,
): boolean {
  const hasMessage = message.trim() !== '';
  switch (verdict) {
    case 'approve':
      return true;
    case 'request-changes':
      return hasMessage;
    case 'comment':
      return hasMessage || unsent > 0;
  }
}
