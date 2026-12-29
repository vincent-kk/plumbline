import type { CommentJudge } from '@plumbline/core/features/pull-request/diff';
import { REVIEW_TEXT } from '../../constants/presentation';

/**
 * Says why a comparison is not shown without its comments.
 * @param path - Of its file, as it is; whoever shows the words cleans them.
 * @param answer - Of which nothing can be shown; missing after a failure.
 */
export function whyNothing(
  path: string,
  answer: Awaited<ReturnType<CommentJudge['withoutComments']>> | undefined,
): string {
  const { stripped, unjudged } = REVIEW_TEXT;
  if (answer?.kind !== 'stripped') {
    return `${path}: ${unjudged[answer?.why ?? 'failed']}`;
  }
  const [before, after] = stripped.same;
  return answer.isWhole
    ? `${stripped.none} ${path}`
    : `${before} ${path} ${after}`;
}
