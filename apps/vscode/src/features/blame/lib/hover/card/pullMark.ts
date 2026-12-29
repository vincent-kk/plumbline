import type { Letters } from '#vscode/features/blame/types/hoverCard';
import type { Markup } from '#vscode/features/blame/types/markup';
import { pullIcon, type ShownPull } from '#vscode/tools/pull-words';
import { icon } from '../markup/icon';
import { inColor } from '../markup/inColor';

/** The icon of a pull request: in the color of its state, or that of a number that was found. */
export function pullMark(
  pull: ShownPull,
  letters: Letters,
  unknownIcon: string,
): Markup {
  const { color, icon: id } = pullIcon(pull, unknownIcon);
  const mark = icon(id, letters);
  return color === undefined ? mark : inColor(color, mark);
}
