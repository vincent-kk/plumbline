import type { Sha } from '@plumbline/core/tools/git';
import type { ViewedMark } from '@plumbline/core/tools/github';
import type { PullDiff } from '@plumbline/core/features/pull-request/diff';
import type { ReviewAttempt, Unsent } from '../../types/unsent';
import { sentText } from '../unsent/sentText';
import { hasWords, NO_WORDS } from '../unsent/words';

/** What goes to GitHub. */
export interface SendPlan {
  /** Missing when only files are marked. */
  readonly review?: Pick<
    ReviewAttempt,
    'body' | 'comments' | 'commit' | 'verdict'
  >;
  readonly marks: readonly (ViewedMark & {
    /** The id of the content that the user has read. */
    readonly blob: Sha;
  })[];
}

/**
 * Chooses what goes to GitHub.
 * @param diff - What the user has read.
 * @param head - The head by GitHub's last word. GitHub marks the files of this one, so none is marked when the user has read
 *   another commit.
 */
export function planSend(
  { comments, draft = NO_WORDS, ticks }: Unsent,
  { facts, files }: Pick<PullDiff, 'facts' | 'files'>,
  head: Sha,
): SendPlan {
  const contents = new Map(files.map(({ newId, path }) => [path, newId]));
  const marks =
    facts.head === head
      ? [...ticks]
          .filter(([path, { blob }]) => contents.get(path) === blob)
          .map(([path, { blob, isViewed }]) => ({ path, isViewed, blob }))
      : [];
  const isReview = comments.length > 0 || hasWords(draft);
  const { body, verdict } = draft;
  return {
    marks,
    ...(isReview && {
      review: { commit: facts.head, verdict, body: sentText(body), comments },
    }),
  };
}
