import { stashName } from '#core/features/graph/data/constants/stashName';
import type { GraphStash } from '#core/features/graph/data/types/graphRefs';

/**
 * Names the entries of the stash that git passed over because their commit is missing: the later
 * ones keep their places. It says nothing of such entries at the very end.
 */
export function lostStashes(stashes: readonly GraphStash[]): string[] {
  const names = new Set(stashes.map(({ name }) => name));
  const lost: string[] = [];
  for (let at = 0, left = stashes.length; left > 0; at++) {
    const name = stashName(at);
    if (names.has(name)) {
      left -= 1;
    } else {
      lost.push(name);
    }
  }
  return lost;
}
