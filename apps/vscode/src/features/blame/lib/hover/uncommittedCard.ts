import { COMMIT_TEXT } from '#vscode/tools/commit-facts';
import type { HoverFrame, HoverUncommitted } from '../../types/hoverCard';
import type { Markup } from '../../types/markup';
import { authorRow } from './card/authorRow';
import { changedLines } from './card/changedLines';
import { codeColumns } from './card/codeColumns';
import { fileTools } from './card/fileTools';
import { escapeText } from './markup/gates/escapeText';
import { markup } from './markup/gates/markup';
import { joinMarkup } from './markup/joinMarkup';
import { strut } from './markup/strut';

/**
 * Makes the hover of a line that is not committed yet, in the rows of the card of a commit. Who changed it is the user, and when is
 * the time of the file.
 */
export function uncommittedCard(
  { change, changedAt, picture, target, tools, userName }: HoverUncommitted,
  frame: HoverFrame,
): Markup {
  const { fileTimeTip, notCommitted } = COMMIT_TEXT;
  const author = {
    info: {
      authorName: userName,
      ...(changedAt !== undefined && { authorTime: changedAt }),
    },
    ...(picture !== undefined && { picture }),
    timeTip: fileTimeTip,
  };
  const parts = [
    authorRow(author, frame),
    strut(Math.round(frame.leastWidth * frame.letters.size)),
    escapeText(notCommitted),
    fileTools(target, frame, tools),
    ...(change
      ? [markup`---`, changedLines(change, codeColumns(frame.letters))]
      : []),
  ];
  return joinMarkup(
    parts.filter((part) => part !== markup``),
    markup`\n\n`,
  );
}
