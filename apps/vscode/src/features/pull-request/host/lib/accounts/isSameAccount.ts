/** Tells whether two names are of one account, which GitHub writes in any case. */
export const isSameAccount = (one: string, other: string): boolean =>
  one.toLowerCase() === other.toLowerCase();
