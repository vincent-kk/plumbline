import type { IndexReport, MaintenanceReport } from '../types/shardStore';

/** The lines the disk store gives its `log`: counts, times and error codes only. */
export const LOG_LINE = {
  /** A hard link failed with `linkError`, so the session's writes stay in memory. */
  diskWritesUnavailable: (linkError: string) =>
    `cache disk writes unavailable (${linkError}); using memory for this session`,
  /** Nothing could be written; told once in a session. */
  writeFailed: (code: string) => `cache write failed (${code})`,
  /** A maintenance pass ended with an error. */
  maintenanceFailed: (code: string) => `cache maintenance failed (${code})`,
  /** The index is loaded. */
  ready: (report: IndexReport) =>
    `cache ready: ${report.shards} shards, ${report.entries} entries, ${Math.round(report.ms)} ms`,
  /** A maintenance pass ran. */
  maintenance: (report: MaintenanceReport) =>
    `cache maintenance: ${report.evictedForSize.length + report.evictedIdle.length} shards evicted, ` +
    `${report.rescuedEntries} rescued, ${report.diskBytes} bytes, ${Math.round(report.ms)} ms`,
} as const;
