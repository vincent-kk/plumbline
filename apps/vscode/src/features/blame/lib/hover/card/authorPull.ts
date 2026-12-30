import type {
  HoverAuthor,
  HoverFrame,
} from '#vscode/features/blame/types/hoverCard';
import { broughtBy } from '#vscode/tools/pull-words';
import { escapeText } from '../markup/gates/escapeText';
import { markup } from '../markup/gates/markup';
import { pageLink } from '../markup/pageLink';
import { space } from '../markup/space';
import { textWidth } from '../text/textWidth';
import { pullMark } from './pullMark';
import type { RowEnd } from './rowEnd';

/** The icon and the gaps take the room of two letters. */
const SIDES = 2;

/**
 * The number of the pull request that brought the commit, for the end of the author's row, where
 * it stays in sight when the message is open. It stands there also when the title names it, since
 * a mark that is missing now and then looks like a mistake. At the end of a shallow clone it may not have brought the line, so
 * that only the row below names it, beside the one that says so.
 */
export function authorPull(
  { isCloneEnd, trace }: Pick<HoverAuthor, 'isCloneEnd' | 'trace'>,
  { letters }: HoverFrame,
): RowEnd {
  const pull = isCloneEnd ? undefined : broughtBy(trace);
  if (pull === undefined) {
    return { piece: markup``, width: 0 };
  }
  const mark = pullMark(pull, letters, pull.unknownIcon);
  const face = `#${pull.number}`;
  const link = pageLink(escapeText(face), pull.url, pull.url);
  return {
    piece: markup`${space(8)}${mark}${space(4)}${link}`,
    width: SIDES + textWidth(face),
  };
}
