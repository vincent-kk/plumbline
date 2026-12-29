import { COMMIT_TEXT } from '#vscode/tools/commit-facts';
import { PRESENTATION } from '../../constants/presentation';
import { authorAndTime } from './authorAndTime';

/**
 * Builds the line-end text of a line that no commit has: `You, 10 minutes ago · Not committed yet`.
 * @param nowSeconds - The present, in Unix seconds.
 * @param changedAt - When the line was changed, in Unix seconds; the text has no time without it.
 */
export function uncommittedText(
  nowSeconds: number,
  changedAt?: number,
): string {
  const { notCommitted, you } = COMMIT_TEXT;
  const told =
    changedAt === undefined ? you : authorAndTime(you, changedAt, nowSeconds);
  return `${told}${PRESENTATION.summarySeparator}${notCommitted}`;
}
