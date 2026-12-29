import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';
import { isPermanent } from './isPermanent';

/**
 * Tells whether a lookup could bring nothing better for a commit. A doubtful number of its title
 * is kept, but looked up again when the user asks.
 */
export function isFinal(record: TraceRecord): boolean {
  const { choice } = record.github ?? {};
  const isDoubtful =
    choice?.kind === 'merged' && choice.fromTitle === 'other-time';
  return isPermanent(record) && !isDoubtful;
}
