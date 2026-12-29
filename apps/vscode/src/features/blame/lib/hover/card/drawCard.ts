import type {
  HoverCommit,
  HoverFrame,
} from '#vscode/features/blame/types/hoverCard';
import type { Markup } from '#vscode/features/blame/types/markup';
import { PRESENTATION } from '#vscode/features/blame/constants/presentation';
import { AUTHOR_PICTURE } from '#vscode/tools/author-pictures';
import { shownPulls } from '#vscode/tools/pull-words';
import { markup } from '../markup/gates/markup';
import { joinMarkup } from '../markup/joinMarkup';
import { strut } from '../markup/strut';
import { authorRow } from './authorRow';
import { changedLines } from './changedLines';
import { chooseLayout } from './chooseLayout';
import { codeColumns } from './codeColumns';
import { messageLines } from './messageLines';
import { pullLines } from './pullLines';
import { toolRow } from './toolRow';

const BREAK = markup`<br>`;
const RULE = markup`---`;
/** Pixels the author's row is higher than the picture. */
const PICTURE_MARGIN = 3;

/**
 * Draws the hover of a committed line: who and when, the title, the message, the tools, the pull
 * requests and the changed line (card `len-6`). The closed card decides what gives way, so that
 * opening a part leaves the others as they are.
 */
export function drawCard(hover: HoverCommit, frame: HoverFrame): Markup {
  const { change, picture, places, target, trace } = hover;
  const { letters, view } = frame;
  const { bodyLines: most, pullRows } = PRESENTATION.hover;
  const closed = {
    ...frame,
    view: { ...view, isExpanded: false, hasAllPulls: false },
  };
  const message = messageLines(hover, closed, most);
  const pulls = Math.min(shownPulls(trace).length, pullRows);
  const layout = chooseLayout(
    {
      title: message.title.length,
      body: message.body.flat().length,
      pulls,
      pullNotes: pullLines(hover, closed, false).length - pulls,
      change: change === undefined ? 0 : change.removed === undefined ? 1 : 2,
    },
    picture === undefined
      ? letters.line
      : Math.round(letters.size * AUTHOR_PICTURE.sides.hoverEm) +
          PICTURE_MARGIN,
    letters,
  );
  const { title, body } = messageLines(hover, frame, layout.bodyCount);
  const heading = joinMarkup(title, BREAK);
  const author = authorRow(hover, frame);
  const rows = pullLines(hover, frame, layout.isPullsShort);
  const isOnGithub = places.repositoryUrl !== undefined;
  const held = strut(Math.round(frame.leastWidth * letters.size));
  const parts = [
    ...(layout.hasTitleGap
      ? [author, held, heading]
      : [markup`${author}${BREAK}${heading}`, held]),
    ...body.map((lines) => joinMarkup(lines, BREAK)),
    toolRow(target, frame, { ...hover, isOnGithub }),
    ...(rows.length > 0 ? [RULE, joinMarkup(rows, BREAK)] : []),
    ...(layout.hasChange && change
      ? [
          ...(layout.hasSecondRule ? [RULE] : []),
          changedLines(change, codeColumns(letters)),
        ]
      : []),
  ];
  return joinMarkup(
    parts.filter((part) => part !== markup``),
    markup`\n\n`,
  );
}
