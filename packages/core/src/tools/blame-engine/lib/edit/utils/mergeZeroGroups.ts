import type { BlameGroup } from '#core/tools/blame-engine/types/fileBlame';
import { isUncommitted } from '../../isUncommitted';

const uncommitted = (group: BlameGroup) => isUncommitted(group.commit);

/**
 * Joins each uncommitted group to the uncommitted group before it, and gives every
 * uncommitted group an original line equal to its final line, as git reports them.
 * @param groups - Groups in final line order without gaps.
 * @returns New groups; a joined group keeps the first group's fields with the summed count.
 */
export function mergeZeroGroups(groups: readonly BlameGroup[]): BlameGroup[] {
  const merged: BlameGroup[] = [];
  for (const each of groups) {
    const group = uncommitted(each)
      ? { ...each, origLine: each.finalLine }
      : each;
    const last = merged.at(-1);
    if (last !== undefined && uncommitted(last) && uncommitted(group)) {
      merged[merged.length - 1] = { ...last, count: last.count + group.count };
    } else {
      merged.push(group);
    }
  }
  return merged;
}
