import type { PullTrace } from '@tools/pr-trace';
import { cleanText } from '@tools/safe-text';
import { circumstanceRow } from '@tools/pull-words';
import type { ShownCommit } from '../../types/detailsModel';

/**
 * Tells why there is no better answer about the pull requests of a commit.
 * @param authSource - Where the token in use came from, told when it has no access.
 */
export function tellCircumstance(
  { circumstance, host, isStored, limitedUntil }: PullTrace,
  authSource: 'gh' | 'vscode' | undefined,
  timeZone?: string,
): ShownCommit['circumstance'] {
  if (circumstance === undefined) {
    return undefined;
  }
  const row = circumstanceRow(
    { host: host && cleanText(host), isStored, limitedUntil },
    circumstance,
    timeZone,
    authSource,
  );
  return { ...row, isWaiting: circumstance === 'looking-up' };
}
