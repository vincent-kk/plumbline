import type {
  HoverAuthor,
  HoverFrame,
} from '#vscode/features/blame/types/hoverCard';
import type { Markup } from '#vscode/features/blame/types/markup';
import { PRESENTATION } from '#vscode/features/blame/constants/presentation';
import { AUTHOR_PICTURE } from '#vscode/tools/author-pictures';
import { cleanText } from '@plumbline/core/tools/safe-text';
import { COMMIT_TEXT, cutName } from '#vscode/tools/commit-facts';
import { datedAge } from '#vscode/tools/time-words';
import { escapeText } from '../markup/gates/escapeText';
import { markup } from '../markup/gates/markup';
import { icon } from '../markup/icon';
import { inColor } from '../markup/inColor';
import { picture } from '../markup/picture';
import { space } from '../markup/space';
import { withTip } from '../markup/withTip';
import { cutText } from '../text/cutText';
import { textWidth } from '../text/textWidth';
import { authorPull } from './authorPull';
import { frameWidth } from './frameWidth';

/** Bold letters are wider than others by this factor. */
const BOLD = 1.06;
/** The calendar and the gaps take the room of these letters. */
const SIDES = 3;

/**
 * Who changed the line and when, as far as that is known, with the picture's place when there is one. In a narrow row the
 * date gives way first and the name next, never the number of the pull request. A short one is filled up to the least width of a
 * card, which every card has by it.
 */
export function authorRow(hover: HoverAuthor, frame: HoverFrame): Markup {
  const { info, picture: image, timeTip } = hover;
  const { letters, nowSeconds, timeZone } = frame;
  const { dateIcon } = COMMIT_TEXT;
  const { hoverEm } = AUTHOR_PICTURE.sides;
  const side = Math.round(letters.size * hoverEm);
  const end = authorPull(hover, frame);
  const name = cleanText(info.authorName);
  const { age, dated } =
    info.authorTime === undefined
      ? { age: '', dated: '' }
      : datedAge(nowSeconds, info.authorTime, timeZone);
  const widest = frameWidth(letters);
  const room = widest - SIDES - end.width - (image === undefined ? 0 : hoverEm);
  const isWide = BOLD * textWidth(name) + textWidth(dated) <= room;
  const when = isWide ? dated : age;
  const shown = cutName(name, (one) =>
    cutText(one, (room - textWidth(when)) / BOLD),
  );
  const place =
    image === undefined
      ? markup``
      : markup`${picture(image, side, letters)}${space(8)}`;
  const time = inColor(
    'descriptionForeground',
    markup`${icon(dateIcon, letters)}${space(5)}*${escapeText(when)}*`,
  );
  const told = timeTip === undefined ? time : withTip(time, timeTip);
  const row = markup`${place}**${escapeText(shown)}**`;
  const free = room - BOLD * textWidth(shown) - textWidth(when);
  const missing = Math.round(
    (free - Math.max(0, widest - PRESENTATION.hover.narrowestEm)) *
      letters.size,
  );
  const rest = missing > 0 ? space(missing) : markup``;
  return when === ''
    ? markup`${row}${end.piece}${rest}`
    : markup`${row}${space(8)}${told}${end.piece}${rest}`;
}
