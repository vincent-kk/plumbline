import type { StoredAnswer } from '#core/tools/pr-trace/types/storedAnswer';
import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';

/**
 * Gives what a record holds of a stored merged pull request, as if GitHub had just said it.
 * @param askedAt - The present, in Unix seconds.
 */
export function storedPull(
  { pulls, picture, fromTitle }: Extract<StoredAnswer, { kind: 'found' }>,
  askedAt: number,
): NonNullable<TraceRecord['github']> {
  const [{ number, mergedAt, repository }] = pulls;
  return {
    choice: {
      ...{ kind: 'merged', number, mergedAt, repository, certain: true },
      ...(fromTitle && { fromTitle }),
    },
    pulls: pulls.map((pull) => ({ ...pull, state: 'merged' })),
    isStored: true,
    isCurrent: true,
    askedAt,
    ...(picture !== undefined && { picture }),
  };
}
