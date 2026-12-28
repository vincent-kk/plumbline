/**
 * Finds the first line that a document still has from a line of the file on; the number of its lines when there is none.
 * @param lines - For each line of the document the one in the file, in their order.
 */
export function firstFrom(lines: readonly number[], line: number): number {
  let [low, high] = [0, lines.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((lines[middle] ?? Infinity) < line) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}
