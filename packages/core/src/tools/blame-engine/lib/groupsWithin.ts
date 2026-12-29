import type {
  BlameGroup,
  FileBlame,
} from '#core/tools/blame-engine/types/fileBlame';

/**
 * Finds the groups that have a line of a range, in the order of their lines, in a table whose groups are in final line
 * order; gaps are allowed.
 * @param first - The first line, counted from 1.
 * @param last - The last line, counted from 1; one before `first` has none.
 */
export function groupsWithin(
  { groups }: FileBlame,
  first: number,
  last: number,
): readonly BlameGroup[] {
  const firstFrom = (isAt: (group: BlameGroup) => boolean, from: number) => {
    let [low, high] = [from, groups.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (isAt(groups[middle]!)) {
        high = middle;
      } else {
        low = middle + 1;
      }
    }
    return low;
  };
  const begin = firstFrom((one) => one.finalLine + one.count > first, 0);
  const end = firstFrom((one) => one.finalLine > last, begin);
  return last < first ? [] : groups.slice(begin, end);
}
