import { NOT_ASKED } from '#core/tools/pr-trace/constants/remotes';
import { CIRCUMSTANCE } from '#core/tools/pr-trace/constants/traces';
import type { PullTrace } from '#core/tools/pr-trace/types/pullTrace';
import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';

/**
 * Tells why a commit has no answer, or no better one (card `len-24`).
 * @param now - The time in Unix seconds; the end of a limit is told only while it lies ahead.
 */
export function circumstanceOf(
  { state, limitedUntil, github, choice }: TraceRecord,
  now: number,
): Pick<PullTrace, 'circumstance' | 'host' | 'limitedUntil'> {
  if (state !== undefined) {
    return {
      circumstance: state,
      ...(limitedUntil !== undefined && limitedUntil > now
        ? { limitedUntil }
        : {}),
    };
  }
  if (github?.choice.kind === 'unknown-commit') {
    return { circumstance: CIRCUMSTANCE.notOnRemote };
  }
  if (github?.choice.kind === 'incomplete') {
    return { circumstance: CIRCUMSTANCE.unreachable };
  }
  if (github === undefined && choice?.kind === 'chosen') {
    return { circumstance: CIRCUMSTANCE.notLookedUp };
  }
  if (github !== undefined || choice?.kind !== 'none') {
    return {};
  }
  const { reason, host } = choice;
  return reason === NOT_ASKED.noGithub
    ? { circumstance: CIRCUMSTANCE.unsupportedHost }
    : { circumstance: reason, ...(host === undefined ? {} : { host }) };
}
