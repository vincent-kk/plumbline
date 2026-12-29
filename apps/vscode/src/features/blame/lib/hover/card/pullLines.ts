import type {
  HoverCommit,
  HoverFrame,
} from '#vscode/features/blame/types/hoverCard';
import type { Markup } from '#vscode/features/blame/types/markup';
import { PRESENTATION } from '#vscode/features/blame/constants/presentation';
import {
  canLookUp,
  PULL_TEXT,
  pullNotes,
  shownPulls,
} from '#vscode/tools/pull-words';
import { commandLink } from '../markup/commandLink';
import { escapeText } from '../markup/gates/escapeText';
import { markup } from '../markup/gates/markup';
import { icon } from '../markup/icon';
import { inColor } from '../markup/inColor';
import { space } from '../markup/space';
import { textWidth } from '../text/textWidth';
import { circumstanceLine } from './circumstanceLine';
import { pullLine } from './pullLine';
import type { RowEnd } from './rowEnd';

const GAP = 5;
const NO_END: RowEnd = { piece: markup``, width: 0 };

/**
 * The rows about the pull requests of the commit: each of them, or that there is none, the other
 * number the history names, and why there is no better answer.
 * @param isShort - Whether a closed card has room for the first pull request alone. The last row
 *   of them then has the button that shows the others.
 */
export function pullLines(
  hover: HoverCommit,
  frame: HoverFrame,
  isShort: boolean,
): Markup[] {
  const { commands, letters, view } = frame;
  const { target, trace } = hover;
  const { lookUp } = PULL_TEXT;
  const { allPulls, fewer, fewerPulls, more, pullRows } = PRESENTATION.hover;
  const pulls = shownPulls(trace);
  const count = isShort ? 1 : pullRows;
  const others = pulls.length - count;
  const shown = view.hasAllPulls ? pulls : pulls.slice(0, count);
  const face = view.hasAllPulls ? fewer : `${others} ${more}`;
  const button = commandLink(
    escapeText(face),
    commands.showHoverView,
    { ...target, ...view, hasAllPulls: !view.hasAllPulls },
    view.hasAllPulls ? fewerPulls : allPulls,
  );
  const quiet = (id: string, text: string) =>
    inColor(
      'descriptionForeground',
      markup`${icon(id, letters)}${space(GAP)}${escapeText(text)}`,
    );
  const rows = [
    ...shown.map((pull, at) =>
      pullLine(
        pull,
        hover,
        frame,
        others > 0 && at === shown.length - 1
          ? { piece: markup`${space(GAP)}${button}`, width: textWidth(face) }
          : NO_END,
      ),
    ),
    ...pullNotes(trace).map(({ icon: id, text }) => quiet(id, text)),
    circumstanceLine(hover, frame),
  ].filter((row) => row !== '');
  const last = rows.pop();
  if (last === undefined || trace === undefined || !canLookUp(trace)) {
    return last === undefined ? rows : [...rows, last];
  }
  const again = commandLink(
    icon(lookUp.icon, letters, lookUp.text),
    commands.lookUp,
    target,
    lookUp.text,
  );
  return [...rows, markup`${last}${space(2 * GAP)}${again}`];
}
