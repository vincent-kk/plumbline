import type { CommitInfo } from '@plumbline/core/tools/blame-engine';
import { nameInLine } from '#vscode/tools/commit-facts';
import { cutColumns } from '@plumbline/core/tools/safe-text';
import { PRESENTATION } from '../../constants/presentation';
import { authorAndTime } from './authorAndTime';

/**
 * Builds the line-end text of a committed line: `Ann Example, 3 days ago · Fix the parser`.
 * @param nowSeconds - The present, in Unix seconds.
 */
export function lineEndText(
  { authorName, authorTime, summary }: CommitInfo,
  nowSeconds: number,
): string {
  const { summaryColumns, summarySeparator } = PRESENTATION;
  const author = nameInLine(authorName);
  const told = authorAndTime(author, authorTime, nowSeconds);
  return `${told}${summarySeparator}${cutColumns(summary, summaryColumns)}`;
}
