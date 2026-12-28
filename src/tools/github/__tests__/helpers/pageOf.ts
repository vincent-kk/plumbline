/** The most entries that GitHub gives at once. */
const PAGE = 100;

/** Which page a question asks for: the first one, or that after a cursor or before one. */
export interface AskedPage {
  readonly after?: unknown;
  /** From the end, before `before` or else the last page of all. */
  readonly isFromEnd?: boolean;
  readonly before?: unknown;
}

/**
 * Makes a page of a list as GitHub does: from either end, always in the order of the list. A cursor is the place of an
 * entry, counted from 1.
 */
export function pageOf(
  count: number,
  { after, before, isFromEnd = false }: AskedPage,
  make: (at: number) => object,
) {
  const end = isFromEnd ? Number(before ?? count + 1) - 1 : count;
  const from = isFromEnd ? Math.max(0, end - PAGE) : Number(after ?? 0);
  const to = Math.min(end, from + PAGE);
  return {
    totalCount: count,
    pageInfo: {
      ...{ hasNextPage: to < count, hasPreviousPage: from > 0 },
      ...{ startCursor: `${from + 1}`, endCursor: `${to}` },
    },
    nodes: Array.from({ length: to - from }, (_, at) => make(from + at)),
  };
}
