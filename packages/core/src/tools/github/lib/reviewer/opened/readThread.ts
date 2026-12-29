import type {
  PullThread,
  ThreadComment,
} from '#core/tools/github/types/openedPull';

const SIDES: ReadonlyMap<unknown, PullThread['side']> = new Map([
  ['LEFT', 'base'],
  ['RIGHT', 'head'],
]);
const isLine = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) > 0;

function readComment(value: unknown): ThreadComment | undefined {
  const { author, body, createdAt } = (value ?? {}) as Partial<
    Record<string, unknown>
  >;
  const { login } = (author ?? {}) as { login?: unknown };
  const at = Date.parse(String(createdAt)) / 1000;
  return typeof body === 'string' && Number.isFinite(at)
    ? {
        ...(typeof login === 'string' && { author: login }),
        body,
        createdAt: at,
      }
    : undefined;
}

function readReviewId(comment: unknown): string | undefined {
  const { pullRequestReview } = (comment ?? {}) as {
    pullRequestReview?: { id?: unknown } | null;
  };
  const { id } = pullRequestReview ?? {};
  return typeof id === 'string' ? id : undefined;
}

/** Reads one conversation; nothing when a field that it needs is missing or of another type. */
export function readThread(value: unknown): PullThread | undefined {
  const { comments, diffSide, isOutdated, isResolved, line, path, startLine } =
    (value ?? {}) as Partial<Record<string, unknown>>;
  const { nodes, totalCount } = (comments ?? {}) as Partial<
    Record<string, unknown>
  >;
  const side = SIDES.get(diffSide);
  const read = Array.isArray(nodes) ? nodes.map(readComment) : [undefined];
  const review = Array.isArray(nodes) ? readReviewId(nodes[0]) : undefined;
  const known = read.filter((one) => one !== undefined);
  return typeof path === 'string' &&
    typeof isResolved === 'boolean' &&
    typeof isOutdated === 'boolean' &&
    typeof totalCount === 'number' &&
    side !== undefined &&
    known.length === read.length
    ? {
        ...{ path, side, isResolved, isOutdated, comments: known },
        ...(isLine(line) && { line }),
        ...(isLine(startLine) && { startLine }),
        commentCount: totalCount,
        ...(review !== undefined && { review }),
      }
    : undefined;
}
