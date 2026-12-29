import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';

/** Whether GitHub surely named a merged pull request, which never changes (card `prt-8`). */
export function isPermanent({ github }: Pick<TraceRecord, 'github'>): boolean {
  return github?.choice.kind === 'merged' && github.choice.certain;
}
