import type {
  HoverCommit,
  HoverFrame,
} from '#vscode/features/blame/types/hoverCard';
import type { Markup } from '#vscode/features/blame/types/markup';
import { pullWords, type ShownPull } from '#vscode/tools/pull-words';
import { escapeText } from '../markup/gates/escapeText';
import { markup } from '../markup/gates/markup';
import { icon } from '../markup/icon';
import { inColor } from '../markup/inColor';
import { pageLink } from '../markup/pageLink';
import { space } from '../markup/space';
import { withTip } from '../markup/withTip';
import { cutText } from '../text/cutText';
import { textWidth } from '../text/textWidth';
import { frameWidth } from './frameWidth';
import { pullMark } from './pullMark';
import type { RowEnd } from './rowEnd';

const GAP = 5;
const QUIET = 'descriptionForeground';
/** Bold letters are wider than others by this factor. */
const BOLD = 1.06;
/** The icon and the gaps of a row take the room of two letters. */
const SIDES = 2;

/** One row of a pull request: its icon, its title or its number, and what is never cut. */
export function pullLine(
  pull: ShownPull,
  { info, trace }: HoverCommit,
  { letters, nowSeconds }: HoverFrame,
  end: RowEnd,
): Markup {
  const {
    name: title,
    tail,
    note,
    tip,
    unknownIcon,
  } = pullWords(pull, trace, nowSeconds, info.summary);
  const { url } = pull;
  const room = frameWidth(letters) - textWidth(tail) - end.width - SIDES;
  const face = cutText(title, room / BOLD);
  const name =
    url === undefined ? escapeText(face) : pageLink(escapeText(face), url, tip);
  const doubt =
    note === undefined
      ? markup``
      : markup`${space(GAP)}${withTip(icon(note.icon, letters, note.text), note.text)}`;
  return markup`${pullMark(pull, letters, unknownIcon)}${space(GAP)}**${name}**${space(GAP)}${inColor(QUIET, escapeText(tail))}${doubt}${end.piece}`;
}
