/** What is doubtful about a number taken from a merge (card `prt-2`). */
export const LOCAL_NOTE = {
  /** An inner merge gave no number that counts, so an outer one answered. */
  outer: 'outer',
  /** Every number belongs to a merge title of another owner. */
  guardRefused: 'guard-refused',
} as const;
