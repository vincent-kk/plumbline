import { PRESENTATION } from '../../constants/presentation';
import { formatRelativeTime } from '#vscode/tools/time-words';

/**
 * Names who wrote a commit and when, as every place beside the code does: `Ann Example, 3 days ago`.
 * @param author - The name as it is shown, cut or not.
 * @param nowSeconds - The present, in Unix seconds.
 */
export const authorAndTime = (
  author: string,
  authorTime: number,
  nowSeconds: number,
): string =>
  `${author}${PRESENTATION.authorSeparator}${formatRelativeTime(nowSeconds, authorTime)}`;
