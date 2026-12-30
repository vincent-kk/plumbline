import type { TraceRecord } from '#tools/pr-trace/types/traceRecord';
import type { HistoryChange } from '../reach/createReferenceMemory';

/**
 * Marks what a change of the references may have made wrong. What was shown stays until it
 * is replaced; the rules run again only where they found nothing, or everywhere in another history.
 */
export function outdate(
  record: TraceRecord,
  change: HistoryChange,
): TraceRecord {
  const { github, local } = record;
  const isKept = change === 'references' && local?.answer !== undefined;
  return {
    ...record,
    github: github && { ...github, isCurrent: false },
    local: isKept ? local : undefined,
    retryAt: undefined,
    isPlaced: false,
    isStoreRead: false,
  };
}
