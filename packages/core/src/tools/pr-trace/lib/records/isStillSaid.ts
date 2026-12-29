import { repositoryName } from '#core/tools/github';
import type { Placement } from '#core/tools/pr-trace/types/placement';
import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';

/**
 * Whether what GitHub said about a commit still counts once `choice` is asked about it. A
 * merged pull request always does; its commit is never placed again.
 */
export function isStillSaid(record: TraceRecord, choice: Placement): boolean {
  return (
    record.choice?.kind === 'chosen' &&
    choice.kind === 'chosen' &&
    repositoryName(record.choice.repository) ===
      repositoryName(choice.repository)
  );
}
