import { POLICY } from '#vscode/features/blame/constants/policy';
import type { DocumentRecord } from '#vscode/features/blame/types/documentRecord';

/**
 * Tells how long a document waits for its blame whose text was read again since its file was written. A single write waits no
 * longer than a save. One that is written all the time is blamed the more often the less that costs, and once in
 * `editPauseMs` at least: neither at each write nor only after the last one.
 * @param reload - When it was blamed last for that reason, and since when the document waits.
 * @param tookMs - What a blame of it takes, as far as that is known.
 * @param now - By the clock of `reload`.
 * @returns Milliseconds.
 */
export function reloadDelay(
  {
    blamedAt = -Infinity,
    since,
  }: Pick<NonNullable<DocumentRecord['reload']>, 'blamedAt' | 'since'>,
  tookMs: number | undefined,
  now: number,
): number {
  const { editPauseMs, reloadRestTimes, savedStateMs } = POLICY;
  const rest = Math.min((tookMs ?? editPauseMs) * reloadRestTimes, editPauseMs);
  const afterLast = Math.min(now + savedStateMs, since + editPauseMs);
  return Math.max(afterLast, blamedAt + rest) - now;
}
