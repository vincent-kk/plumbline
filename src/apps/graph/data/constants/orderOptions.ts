import type { GraphOrder } from '../types/graphRows';

/** git's option for each order of the rows. */
export const ORDER_OPTION: Readonly<Record<GraphOrder, string>> = {
  date: '--date-order',
  'author-date': '--author-date-order',
  topology: '--topo-order',
};
