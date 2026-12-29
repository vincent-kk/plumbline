import type { HistoryChange } from '../../types/history';

/** Tells whether only a fetch would tell the rest of a history. */
export const mayGoOn = (entries: readonly HistoryChange[]): boolean =>
  entries.some(({ mayBeRenamed }) => mayBeRenamed);
