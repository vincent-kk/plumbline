/** What a row says of its commit; a row holds the sum of those that are true. */
export const ROW_FLAG = {
  /** It has several parents, also when only the first one is followed. */
  merge: 1,
  /** It is an entry of the stash. */
  stash: 2,
  /** A shallow clone left its parents out, so it only looks like the first commit. */
  parentsMissing: 4,
} as const;
