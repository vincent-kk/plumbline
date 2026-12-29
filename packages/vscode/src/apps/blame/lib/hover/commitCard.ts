import { authorFigure } from '#vscode/tools/author-pictures';
import { ELLIPSIS } from '@plumbline/core/tools/safe-text';
import { PRESENTATION } from '../../constants/presentation';
import type { HoverCommit, HoverFrame } from '../../types/hoverCard';
import type { Markup } from '../../types/markup';
import { drawCard } from './card/drawCard';

/**
 * Makes the hover of a committed line. VS Code cuts a long text without a word, and the tools at
 * its end with it, so a card that is too long has the figure for the picture first, then loses the links of its texts, and
 * then most of its message.
 */
export function commitCard(hover: HoverCommit, frame: HoverFrame): Markup {
  const { picture } = hover;
  const { cardLimit, shortBodyLimit } = PRESENTATION.hover;
  const card = drawCard(hover, frame);
  if (card.length <= cardLimit) {
    return card;
  }
  if (picture !== undefined && picture !== authorFigure()) {
    return commitCard({ ...hover, picture: authorFigure() }, frame);
  }
  const places = { ...hover.places, isWithoutLinks: true } as const;
  const plain = drawCard({ ...hover, places }, frame);
  if (plain.length <= cardLimit || hover.body === undefined) {
    return plain;
  }
  const body = `${hover.body.slice(0, shortBodyLimit)}${ELLIPSIS}`;
  return drawCard({ ...hover, places, body }, frame);
}
