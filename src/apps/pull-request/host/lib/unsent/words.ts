import type { UnsentDraft } from '../../types/unsent';
import { plainText } from './plainText';

/** What a form holds that nobody has touched. */
export const NO_WORDS: UnsentDraft = { verdict: 'comment', body: '' };

/** Whether two forms say the same to GitHub. */
export const isSameWords = (
  one: UnsentDraft = NO_WORDS,
  other: UnsentDraft = NO_WORDS,
): boolean =>
  one.verdict === other.verdict &&
  plainText(one.body) === plainText(other.body);

/** Whether a form says anything, so that a review can consist of it alone. */
export const hasWords = (draft?: UnsentDraft): boolean =>
  !isSameWords(draft, NO_WORDS);
