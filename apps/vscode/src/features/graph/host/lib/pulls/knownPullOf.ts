import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import { canLookUp } from '#vscode/tools/pull-words';
import type { KnownPull } from '../../types/hostMessage';

/**
 * Tells what a menu can say of the pull request of a commit, by the rule of the code lenses: a number that has a page can be
 * opened, also one that GitHub has not confirmed.
 * @param trace - Missing until anything was found out.
 * @param isAsked - Whether GitHub is asked about it: by itself, or since the user pressed in this menu. An answer that is missing is
 *   offered to be looked up else, also after a failure that is remembered.
 * @param authSource - Where the sign-in for the host of the trace came from.
 */
export function knownPullOf(
  trace: PullTrace | undefined,
  isAsked: boolean,
  authSource?: 'gh' | 'vscode',
): KnownPull {
  if (trace === undefined) {
    return { kind: isAsked ? 'waiting' : 'unasked' };
  }
  const { circumstance, grade, host, limitedUntil, number, url } = trace;
  if (number !== undefined && url !== undefined) {
    return { kind: 'number', number };
  }
  if (grade === 'none') {
    return { kind: 'none' };
  }
  if (circumstance === 'looking-up') {
    return { kind: 'waiting' };
  }
  if (circumstance === 'not-looked-up' || (!isAsked && canLookUp(trace))) {
    return { kind: 'unasked' };
  }
  return {
    kind: 'unknown',
    ...(circumstance && { circumstance }),
    ...(host !== undefined && { host }),
    ...(limitedUntil !== undefined && { limitedUntil }),
    ...(authSource && { authSource }),
  };
}
