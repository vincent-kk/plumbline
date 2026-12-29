import type {
  CommentJudge,
  WithoutComments,
} from '@plumbline/core/features/pull-request/diff';

/**
 * Gives both texts without their comments when something was left out and they differ. Else there is nothing to show but the
 * comparison itself, or nothing at all.
 * @param answer - Missing after a failure.
 */
export const leftOut = (
  answer: Awaited<ReturnType<CommentJudge['withoutComments']>> | undefined,
): WithoutComments | undefined =>
  answer?.kind === 'stripped' && !answer.isWhole && answer.base !== answer.head
    ? answer
    : undefined;
