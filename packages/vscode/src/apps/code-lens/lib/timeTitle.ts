import { COMMIT_TEXT } from '#vscode/tools/commit-facts';
import { formatRelativeTime } from '#vscode/tools/time-words';
import { keepIconSpace, statusLine } from '@plumbline/core/tools/safe-text';
import type { SymbolSummary } from './symbolSummary';

/**
 * Writes when a symbol changed last, such as `3 days ago`; one of only uncommitted lines shows its icon and text.
 * @returns An empty text while the names are unknown.
 */
export function timeTitle(
  { latest, uncommittedOnly }: SymbolSummary,
  nowSeconds: number,
): string {
  if (uncommittedOnly) {
    const { notCommittedIcon: icon, notCommitted: text } = COMMIT_TEXT;
    return keepIconSpace(statusLine({ icon, text }));
  }
  return latest === undefined
    ? ''
    : formatRelativeTime(nowSeconds, latest.info.authorTime);
}
