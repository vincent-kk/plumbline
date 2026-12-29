/** Entries of a list, and where the next ones begin. */
export interface Connection {
  readonly nodes: readonly unknown[];
  readonly next?: string;
}

/**
 * Reads one page of a list.
 * @returns Nothing when it is unclear what it holds or whether another page follows.
 */
export function readConnection(value: unknown): Connection | undefined {
  const { nodes, pageInfo } = (value ?? {}) as {
    nodes?: unknown;
    pageInfo?: { hasNextPage?: unknown; endCursor?: unknown } | null;
  };
  const { hasNextPage, endCursor } = pageInfo ?? {};
  if (!Array.isArray(nodes) || typeof hasNextPage !== 'boolean') {
    return undefined;
  }
  if (!hasNextPage) {
    return { nodes };
  }
  return typeof endCursor === 'string' ? { nodes, next: endCursor } : undefined;
}
