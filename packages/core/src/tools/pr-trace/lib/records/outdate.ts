import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';

/**
 * Marks what a change of the references may have made wrong. What was shown stays until it
 * is replaced; the rules run again only where they found nothing.
 */
export function outdate(record: TraceRecord): TraceRecord {
  const { github, local } = record;
  return {
    ...record,
    github: github && { ...github, isCurrent: false },
    local: local?.answer === undefined ? undefined : local,
    retryAt: undefined,
    isPlaced: false,
    isStoreRead: false,
  };
}
