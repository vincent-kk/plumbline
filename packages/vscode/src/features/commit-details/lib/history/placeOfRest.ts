import type { ChangeList } from '../../types/history';
import { mayGoOn } from './mayGoOn';

/**
 * Finds the commit that stands where the row for the rest of a history was: the first one that came, or the last one
 * when none did.
 * @param before - The list above that row.
 * @param now - The list after the rest was fetched.
 * @returns Its id; none while that row still stands there.
 */
export function placeOfRest(
  { entries: before }: ChangeList,
  { entries: now }: ChangeList,
): string | undefined {
  const known = new Set(before.map(({ commit }) => commit));
  const come = now.find(({ commit }) => !known.has(commit)) ?? now.at(-1);
  return mayGoOn(now) ? undefined : come?.commit;
}
