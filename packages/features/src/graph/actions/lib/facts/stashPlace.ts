import type { GraphRefs } from '#features/graph/data';
import type { Sha } from '@plumbline/tools/git';
import { refuse } from '../engine/refuse';

/** git's name of an entry. */
const PLACE = /^stash@\{(\d+)\}$/;

/** Finds the present place of a stash, or refuses the operation: git knows it by its place only. */
export function stashPlace({ stashes }: GraphRefs, stash: Sha) {
  const found = stashes.find(({ commit }) => commit === stash);
  const { name, message } = found ?? refuse('not-found');
  // Not its place in the list: an entry that cannot be read is not in there.
  const [, index] = PLACE.exec(name) ?? refuse('not-found');
  return { index: Number(index), message };
}
