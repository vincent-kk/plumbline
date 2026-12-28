import type { BlameGroup } from '../../types/fileBlame';

/** Stands for an absent path; no hexadecimal text equals it. */
const NO_PATH = '-';

const hex = (path: Uint8Array | undefined) =>
  path === undefined ? NO_PATH : Buffer.from(path).toString('hex');

const kind = ({ origPath, previousPath, ...rest }: BlameGroup) =>
  JSON.stringify([
    rest.commit,
    rest.boundary,
    rest.previousCommit,
    rest.ignored,
    rest.unblamable,
    hex(origPath),
    hex(previousPath),
  ]);

/**
 * Merges groups as they come joined in git's porcelain output: a group joins the one before
 * it when commit, original path, `boundary`, previous commit, previous path, `ignored`
 * and `unblamable` are equal and both the final lines and the original lines continue
 * without a gap. They come apart with `--incremental`.
 * @param groups - Groups in final line order.
 * @returns New groups; a merged group keeps the first group's fields with the summed count.
 */
export function coalesceGroups(groups: readonly BlameGroup[]): BlameGroup[] {
  const merged: BlameGroup[] = [];
  for (const group of groups) {
    const last = merged.at(-1);
    if (
      last !== undefined &&
      kind(last) === kind(group) &&
      last.finalLine + last.count === group.finalLine &&
      last.origLine + last.count === group.origLine
    ) {
      merged[merged.length - 1] = { ...last, count: last.count + group.count };
    } else {
      merged.push(group);
    }
  }
  return merged;
}
