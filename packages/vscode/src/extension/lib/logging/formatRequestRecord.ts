import type { RequestEnd } from '@plumbline/core/tools/github';

/** The status field of a request that got no response. */
const NO_STATUS = 'none';

/** The kind field of a request that succeeded. */
const SUCCESS_KIND = 'ok';

/**
 * Formats the log line of one request to GitHub: the time, the name of the question, the
 * duration, the status and the failure kind. No address, header or body enters it (card `sh-12`).
 * @param at - When the request ended.
 * @returns For example `2026-12-22T03:00:00.000Z github opened-pull 312ms status=200 kind=ok`.
 */
export function formatRequestRecord(at: Date, end: RequestEnd): string {
  const {
    durationMs,
    failure = SUCCESS_KIND,
    question,
    status = NO_STATUS,
  } = end;
  return `${at.toISOString()} github ${question} ${Math.round(durationMs)}ms status=${status} kind=${failure}`;
}
