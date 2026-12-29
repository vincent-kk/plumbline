import type {
  HoverCommit,
  HoverFrame,
} from '#vscode/features/blame/types/hoverCard';
import type { Markup } from '#vscode/features/blame/types/markup';
import { cleanText, ELLIPSIS, upTo } from '@plumbline/core/tools/safe-text';
import { COMMIT_TEXT } from '#vscode/tools/commit-facts';
import { PRESENTATION } from '#vscode/features/blame/constants/presentation';
import { commandLink } from '../markup/commandLink';
import { escapeText } from '../markup/gates/escapeText';
import { markup } from '../markup/gates/markup';
import { keepText } from '../text/keepText';
import { linkText } from '../text/linkText';
import { splitParts } from '../text/splitParts';
import { textWidth } from '../text/textWidth';
import { frameWidth } from './frameWidth';
import { paragraphsOf } from './utils/paragraphsOf';
import { textLines, type TextLine } from './utils/textLines';

/**
 * The lines of the title, and the paragraphs of the message below it with theirs. A closed card has a few
 * lines in one paragraph, and the last one it has room for ends with the button that opens the rest. A title that
 * is cut leaves no room for the message, so there is one button at most.
 * @param count - The lines of the message a closed card has room for.
 */
export function messageLines(
  { body = '', info, places, target }: HoverCommit,
  { commands, letters, view }: HoverFrame,
  count: number,
): {
  readonly title: readonly Markup[];
  readonly body: readonly (readonly Markup[])[];
} {
  const { bodyLimit, showAll, showLess, titleLimit } = COMMIT_TEXT;
  const { titleLines } = PRESENTATION.hover;
  const ellipsis = ELLIPSIS;
  const { uri } = target;
  const open = { command: commands.openCommit, uri };
  const width = frameWidth(letters);
  const linesOf = (text: string) => textLines(text, places, width);
  const write = ({ parts }: Pick<TextLine, 'parts'>) => linkText(parts, open);
  const title = linesOf(upTo(cleanText(info.summary), titleLimit));
  const paragraphs = paragraphsOf(upTo(body, bodyLimit)).map((lines) =>
    lines.flatMap(linesOf),
  );
  const below = paragraphs.flat();
  const { isExpanded } = view;
  const name = isExpanded ? showLess : showAll;
  const asked = { ...target, ...view, isExpanded: !isExpanded };
  const button = commandLink(
    escapeText(name),
    commands.showHoverView,
    asked,
    name,
  );
  const isTitleCut = title.length > titleLines;
  if (isTitleCut ? isExpanded : isExpanded && below.length > count) {
    const last = paragraphs.at(-1) ?? [];
    return {
      title: title.map(write),
      body: [
        ...paragraphs.slice(0, -1).map((lines) => lines.map(write)),
        [...last.map(write), button],
      ],
    };
  }
  /** Writes the first lines, the last of them cut for the mark and the button. */
  const cut = (lines: readonly TextLine[], most: number) => {
    const last = lines[most - 1];
    if (lines.length <= most || last === undefined) {
      return lines.map(write);
    }
    const room = width - textWidth(`${ellipsis} ${showAll}`);
    const end = keepText(last.text, room).length;
    const [parts = []] = splitParts(last.parts, [{ start: 0, end }]);
    return [
      ...lines.slice(0, most - 1).map(write),
      markup`${write({ parts })}${escapeText(ellipsis)} ${button}`,
    ];
  };
  return {
    title: cut(title, titleLines),
    body: isTitleCut ? [] : [cut(below, count)],
  };
}
