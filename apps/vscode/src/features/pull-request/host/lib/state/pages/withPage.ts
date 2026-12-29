import type {
  OpenedPull,
  PullPieces,
  PullThread,
} from '@plumbline/core/tools/github';
import { withoutTwice } from '../../comments/withoutTwice';
import type { KnownPull } from '#vscode/features/pull-request/host/types/review';

/**
 * Adds a further page to what is known of a pull request.
 * @param arriving - The conversations of the same answer that are not shown yet, because those of an older one are. They
 *   take the place of these with the last page.
 */
export function withPage(
  { next: _, threads, viewed, ...opened }: OpenedPull,
  arriving: readonly PullThread[] | undefined,
  page: PullPieces,
): KnownPull {
  const read = withoutTwice([...(arriving ?? threads), ...page.threads]);
  const isShown = arriving === undefined || page.next?.threads === undefined;
  return {
    opened: {
      ...{ ...opened, ...page },
      viewed: new Map([...viewed, ...page.viewed]),
      threads: isShown ? read : threads,
    },
    arriving: isShown ? undefined : read,
  };
}
