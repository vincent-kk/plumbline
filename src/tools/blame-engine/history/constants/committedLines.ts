/**
 * Makes `blame` compare the text on standard input, with spaces ignored as in every blame here, and print
 * places without the lines.
 */
export const AS_COMMITTED: readonly string[] = [
  ...['--incremental', '-w', '--contents', '-'],
];
