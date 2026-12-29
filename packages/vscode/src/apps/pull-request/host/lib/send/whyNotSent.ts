import type { OpenedPull } from '@plumbline/core/tools/github';
import { REVIEW_TEXT } from '../../constants/presentation';
import type { UnsentDraft } from '../../types/unsent';

/** Tells why a review may not leave whatever waits, before anybody is asked; nothing when it may. */
export function whyNotSent(
  mayWrite: boolean,
  { isMine }: Pick<OpenedPull, 'isMine'>,
  { body, verdict }: UnsentDraft,
): string | undefined {
  const { needsMessage, notTrusted, ownPull } = REVIEW_TEXT.sending;
  if (!mayWrite) {
    return notTrusted;
  }
  if (isMine && verdict !== 'comment') {
    return ownPull;
  }
  return verdict === 'request-changes' && body.trim() === ''
    ? needsMessage
    : undefined;
}
