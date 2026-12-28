/** The exit field of a run that ended without an exit code. */
const NO_EXIT_CODE = 'none';

/** The kind field of a run that succeeded. */
const SUCCESS_KIND = 'ok';

/** What one finished git run may leave in the log (card `sh-12`). */
export interface RunRecord {
  /** When the run ended. */
  readonly at: Date;
  /** How long it ran, in milliseconds. */
  readonly durationMs: number;
  /** The exit code, or `null` when it ended on a signal or never started. */
  readonly exitCode: number | null;
  /** The `GitError` kind, or `undefined` for a success. */
  readonly errorKind: string | undefined;
}

/**
 * Formats a log line that holds only the time, the duration, the exit code and the
 * error kind. Arguments, paths, addresses and git's messages never enter it.
 *
 * @param record - The run to log.
 * @returns For example `2026-12-22T03:00:00.000Z git 12ms exit=128 kind=fatal`.
 */
export function formatRunRecord(record: RunRecord): string {
  const exit =
    record.exitCode === null ? NO_EXIT_CODE : String(record.exitCode);
  const kind = record.errorKind ?? SUCCESS_KIND;
  return `${record.at.toISOString()} git ${Math.round(record.durationMs)}ms exit=${exit} kind=${kind}`;
}
