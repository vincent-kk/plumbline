/**
 * The 40-line file the hostile suites edit.
 *
 * @param prefix - Text before each line number.
 * @returns `"<prefix> <n> original"` for n from 1 to 40.
 */
export function numberedLines(prefix = 'line'): string[] {
  return Array.from(
    { length: 40 },
    (_, index) => `${prefix} ${index + 1} original`,
  );
}
