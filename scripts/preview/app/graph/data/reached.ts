import type { MadeUpCommit } from './madeUpRepository';

/** Finds the commits that lead to these, among commits with children before their parents. */
export function reached(
  commits: readonly MadeUpCommit[],
  starts: readonly string[],
): ReadonlySet<string> {
  const found = new Set(starts);
  for (const { commit, parents } of commits) {
    if (found.has(commit)) {
      parents.forEach((parent) => found.add(parent));
    }
  }
  return found;
}
