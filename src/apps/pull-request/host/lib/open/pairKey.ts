import type { Pair } from './pairOf';

/** Gives a key that two pairs have in common only when both of their documents are the same. */
export const pairKey = ({ left, right }: Pair): string =>
  JSON.stringify([left, right]);
