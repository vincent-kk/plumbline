import type { Sha } from '#core/tools/git';
import { RETRY_AFTER_SECONDS } from '#core/tools/pr-trace/constants/traces';
import type { TraceContext, TraceJob } from '../../context/traceContext';

/** Notes that git failed for commits, so that they are not tried again at every scroll. */
export function failJob(
  { nowSeconds }: TraceContext,
  { update }: TraceJob,
  commits: readonly Sha[],
): void {
  const retryAt = nowSeconds() + RETRY_AFTER_SECONDS;
  commits.forEach((commit) => update(commit, { retryAt }));
}
