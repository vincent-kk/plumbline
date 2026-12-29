import type { PullThread } from '@plumbline/core/tools/github';
import { plainText } from '../unsent/plainText';

/** Gives what a conversation begins with as one text, by which that of a comment that was sent is known again at GitHub. */
export const wordsOf = ({
  comments,
  path,
}: Pick<PullThread, 'comments' | 'path'>): string =>
  JSON.stringify([path, plainText(comments[0]?.body ?? '')]);
