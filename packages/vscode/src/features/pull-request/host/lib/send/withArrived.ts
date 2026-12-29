import type { OpenedPull, ViewedMark } from '@plumbline/core/tools/github';
import type { UnsentComment } from '../../types/unsent';
import { withoutTwice, type SentThread } from '../comments/withoutTwice';
import { wordsOf } from '../comments/wordsOf';

/** What GitHub has got. */
export interface Taken {
  readonly marks?: readonly ViewedMark[];
  readonly review?: {
    readonly id: string;
    /** None of a review for another commit than the head, where their lines are others. */
    readonly comments: readonly UnsentComment[];
  };
}

/**
 * Adds to an answer of GitHub what it has got since, so that it need not be asked again. The answer can have it already.
 * @param now - In Unix seconds.
 */
export function withArrived(
  opened: OpenedPull,
  { marks = [], review }: Taken,
  now: number,
): OpenedPull {
  const viewed = marks.map(
    ({ isViewed, path }) => [path, isViewed ? 'viewed' : 'unviewed'] as const,
  );
  const { comments = [], id = '' } = review ?? {};
  const often = new Map<string, number>();
  const threads = comments.map(
    ({ body, line, path, startLine }): SentThread => {
      const said = [{ author: opened.viewer, body, createdAt: now }];
      const words = wordsOf({ comments: said, path });
      const nth = (often.get(words) ?? 0) + 1;
      often.set(words, nth);
      return {
        ...{ path, line, side: 'head', comments: said },
        ...(startLine !== undefined && { startLine }),
        ...{ isResolved: false, isOutdated: false, commentCount: 1 },
        ...{ review: id, outOf: comments.length, nth, isSent: true },
      };
    },
  );
  return {
    ...opened,
    viewed: new Map([...opened.viewed, ...viewed]),
    threads: withoutTwice([...opened.threads, ...threads]),
  };
}
