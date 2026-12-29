import type { CommitText } from '@plumbline/core/features/graph/data';
import { LIMITS } from '../../constants/limits';
import type { RowText } from '../../types/hostMessage';
import { cutText } from '../rows/cutText';

/** Makes what the page is told of a commit, cut at the limits. */
export const rowTextOf = ({
  author,
  authorTime,
  title,
}: CommitText): RowText => ({
  author: cutText(author, LIMITS.authorMax),
  authorTime,
  title: cutText(title, LIMITS.titleMax),
});
