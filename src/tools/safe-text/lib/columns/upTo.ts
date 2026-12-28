import { ELLIPSIS } from '../../constants/ellipsis';

/**
 * Cuts a text somebody else wrote where it is longer than what is read of it, and marks the cut;
 * Open Commit has the rest.
 */
export const upTo = (text: string, limit: number): string =>
  text.length > limit ? `${text.slice(0, limit)}${ELLIPSIS}` : text;
