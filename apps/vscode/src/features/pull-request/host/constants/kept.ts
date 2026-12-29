/**
 * How much a window keeps, the ones used last. All of what was read can be read again, and one pull request can have
 * thousands of files.
 */
export const KEPT = {
  /** Pull requests with their files, commits and conversations. */
  pulls: 10,
  /** Commits with the list of their files. */
  commits: 16,
  /** Pull requests that were opened and of which nothing waits to be sent; one of which something waits stays in any case. */
  settled: 100,
  /** Pull requests with the files whose tick fell because they changed, which is written nowhere: later they look like unread ones. */
  fallen: 100,
  /** Comparisons that were opened, beside those in a tab. */
  comparisons: 100,
  /** Files with the lines that take a comment. */
  files: 100,
} as const;
