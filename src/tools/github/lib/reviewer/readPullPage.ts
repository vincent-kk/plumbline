import type { PullPage, PullSummary } from '../../types/pullRequests';
import { cutTitle } from '../pulls/cutTitle';
import { isPullNumber } from '../pulls/isPullNumber';

/** Reads one entry, or `undefined` when a needed field is missing or of another type. */
function readSummary(node: unknown): PullSummary | undefined {
  const { number, title, updatedAt, author } = (node ?? {}) as Partial<
    Record<string, unknown>
  >;
  const at = Date.parse(String(updatedAt)) / 1000;
  const { login } = (author ?? {}) as { login?: unknown };
  return isPullNumber(number) &&
    typeof title === 'string' &&
    Number.isFinite(at)
    ? {
        number,
        title: cutTitle(title),
        updatedAt: at,
        ...(typeof login === 'string' ? { author: login } : {}),
      }
    : undefined;
}

/**
 * Reads one page of a list of pull requests.
 * @param list - The field of the answer that holds the page.
 * @returns The page, or `undefined` when an entry cannot be read or it is unclear whether
 *   another page follows.
 */
export function readPullPage(list: unknown): PullPage | undefined {
  const { nodes, pageInfo } = (list ?? {}) as {
    nodes?: unknown;
    pageInfo?: { hasNextPage?: unknown; endCursor?: unknown } | null;
  };
  const { hasNextPage, endCursor } = pageInfo ?? {};
  const pulls = Array.isArray(nodes) ? nodes.map(readSummary) : [undefined];
  if (
    typeof hasNextPage !== 'boolean' ||
    !pulls.every((pull) => pull !== undefined)
  ) {
    return undefined;
  }
  if (!hasNextPage) {
    return { pulls };
  }
  return typeof endCursor === 'string' ? { pulls, next: endCursor } : undefined;
}
