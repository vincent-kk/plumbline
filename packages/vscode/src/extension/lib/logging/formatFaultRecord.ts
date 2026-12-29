import { errorName } from '@plumbline/core/tools/safe-text';

/** Said when what listens to the changes of a repository throws. */
const FAULT = 'a change of a repository could not be told of';

/**
 * Formats the log line of an error that a listener threw. Its message and its stack stay out, since they can hold a
 * path and what git said (card `sh-12`).
 * @returns For example `2026-12-22T03:00:00.000Z a change of a repository could not be told of (ENOENT)`.
 */
export function formatFaultRecord(at: Date, error: unknown): string {
  return `${at.toISOString()} ${FAULT} (${errorName(error)})`;
}
