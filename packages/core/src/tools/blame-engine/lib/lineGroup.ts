import type {
  BlameGroup,
  FileBlame,
} from '#core/tools/blame-engine/types/fileBlame';

/**
 * Finds the group of a line in a table whose groups are in final line order; gaps,
 * as in a table still streaming, are allowed.
 * @param line - The line, counted from 1.
 * @returns The group, or `undefined` for a line no group covers.
 */
export function lineGroup(
  blame: FileBlame,
  line: number,
): BlameGroup | undefined {
  let low = 0;
  let high = blame.groups.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const group = blame.groups[middle]!;
    if (line < group.finalLine) {
      high = middle - 1;
    } else if (line >= group.finalLine + group.count) {
      low = middle + 1;
    } else {
      return group;
    }
  }
  return undefined;
}
