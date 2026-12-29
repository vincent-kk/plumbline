import type { PullSettings } from '../../types/facts';
import { TRUE } from './isTrue';

/** How a pull ends: git's options are chosen from these. */
export type PullWay =
  | {
      readonly kind: 'merge';
      readonly fastForward?: 'allow' | 'never' | 'only';
    }
  | { readonly kind: 'rebase'; readonly keepsMerges: boolean }
  /** Only `git pull` itself can do what the setting says. */
  | { readonly kind: 'terminal' };

const FALSE = ['false', 'no', 'off', '0'];
const MERGES = ['merges', 'm'];

/** Reads `pull.ff`; nothing when it has no value git knows. */
function fastForwardOf(value: string) {
  const known = value.toLowerCase();
  if (known === 'only') {
    return 'only';
  }
  return TRUE.includes(known)
    ? 'allow'
    : FALSE.includes(known)
      ? 'never'
      : undefined;
}

/** Tells whether git joins two sides only when it is told how: no setting says it, or one lets it join nothing. */
export const needsWay = ({ rebase, fastForward }: PullSettings): boolean =>
  fastForward === undefined
    ? rebase === undefined
    : fastForwardOf(fastForward) === 'only';

/**
 * Decides how a pull ends, as `git pull` would.
 * @param chosen - What the user picked for this pull; it wins over the settings.
 */
export function pullWay(
  { rebase, fastForward }: PullSettings,
  chosen: 'merge' | 'rebase' | undefined,
): PullWay {
  const known = rebase?.toLowerCase();
  const ff = fastForward === undefined ? undefined : fastForwardOf(fastForward);
  const isUnknown =
    (fastForward !== undefined && ff === undefined) ||
    (chosen === undefined &&
      known !== undefined &&
      ![...TRUE, ...FALSE, ...MERGES].includes(known));
  if (isUnknown) {
    return { kind: 'terminal' };
  }
  // Whoever picks a merge wants the commit that a setting would refuse.
  const isJoined = chosen === 'merge' && ff === 'only';
  const isRebase =
    chosen === undefined
      ? known !== undefined && !FALSE.includes(known)
      : chosen === 'rebase';
  return isRebase
    ? { kind: 'rebase', keepsMerges: MERGES.includes(known ?? '') }
    : { kind: 'merge', ...(ff && { fastForward: isJoined ? 'allow' : ff }) };
}
