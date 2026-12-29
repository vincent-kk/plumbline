import type { WriteRecord } from '@plumbline/core/tools/git';

/**
 * Formats a log line of a call that changed a repository for the user, who can read there what was run. The
 * command is as the git module gives it, without credentials.
 * @returns For example `2026-12-23T03:00:00.000Z git 12ms exit=0 kind=exited git switch main`.
 */
export function formatWriteRecord(
  at: Date,
  { command, durationMs, exitCode, kind }: WriteRecord,
): string {
  const exit = exitCode === undefined ? 'none' : String(exitCode);
  return `${at.toISOString()} git ${Math.round(durationMs)}ms exit=${exit} kind=${kind} ${command}`;
}
