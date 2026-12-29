import type {
  HoverCommit,
  HoverFrame,
} from '#vscode/features/blame/types/hoverCard';
import type { Markup } from '#vscode/features/blame/types/markup';
import { cleanText } from '@plumbline/core/tools/safe-text';
import { PRESENTATION } from '#vscode/features/blame/constants/presentation';
import {
  canLookUp,
  circumstanceRow,
  PULL_TEXT,
} from '#vscode/tools/pull-words';
import { commandLink } from '../markup/commandLink';
import { escapeText } from '../markup/gates/escapeText';
import { markup } from '../markup/gates/markup';
import { icon } from '../markup/icon';
import { inColor } from '../markup/inColor';
import { space } from '../markup/space';
import { withTip } from '../markup/withTip';
import { cutText } from '../text/cutText';
import { textWidth } from '../text/textWidth';
import { frameWidth } from './frameWidth';

const GAP = 5;
/** The icon of the row, and that of the lookup, take the room of this many letters with their gaps. */
const ICON = 2;

/** Why there is no better answer, with what the user can do about it; empty without a reason. */
export function circumstanceLine(
  { authSource, trace }: HoverCommit,
  { commands, letters, timeZone }: HoverFrame,
): Markup {
  const { tipLimit } = PRESENTATION.hover;
  const { separator, signIn } = PULL_TEXT;
  if (trace?.circumstance === undefined) {
    return markup``;
  }
  const { circumstance } = trace;
  const textOf = (host: string | undefined) => {
    const row = circumstanceRow(
      { ...trace, host },
      circumstance,
      timeZone,
      authSource,
    );
    return [row.text, ...(row.detail === undefined ? [] : [row.detail])].join(
      separator,
    );
  };
  const host = trace.host && cleanText(trace.host).slice(0, tipLimit);
  const whole = textOf(host);
  const needsSignIn = circumstance === 'auth-required';
  const button = needsSignIn ? textWidth(signIn.text) : 0;
  const room = frameWidth(letters) - button - ICON * (canLookUp(trace) ? 2 : 1);
  // Only the host is cut: the rest names the setting that helps.
  const shown = textOf(host && cutText(host, room - textWidth(textOf(''))));
  const mark = icon(circumstanceRow(trace, circumstance).icon, letters);
  const face = inColor(
    'descriptionForeground',
    markup`${mark}${space(GAP)}${escapeText(shown)}`,
  );
  const row = whole === shown ? face : withTip(face, whole);
  if (!needsSignIn) {
    return row;
  }
  const { text } = signIn;
  const link = commandLink(escapeText(text), commands.signIn, undefined, text);
  return markup`${row}${space(2 * GAP)}${link}`;
}
