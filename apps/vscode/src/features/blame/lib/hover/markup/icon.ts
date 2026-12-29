import type { Letters } from '#vscode/features/blame/types/hoverCard';
import type { Markup } from '#vscode/features/blame/types/markup';
import { markup } from './gates/markup';
import { nameToken } from './gates/nameToken';
import { liftBox } from './utils/liftBox';

/** VS Code puts an icon in a box this part of the letters' size below the top of the box. */
const SUNK = 0.17;

/**
 * Draws a codicon in the middle of its line.
 * @param id - Its name, with a modifier after `~` as in `loading~spin`.
 * @param name - The name for screen readers when the icon stands alone.
 */
export function icon(id: string, { size }: Letters, name = ''): Markup {
  const [shape = '', modifier] = id.split('~');
  const classes = markup`codicon codicon-${nameToken(shape)}`;
  return modifier === undefined
    ? liftBox({ classes, height: size, size, name })
    : // The box is higher than the icon, so an icon that turned with it would sway.
      liftBox({
        classes: markup`codicon codicon-still`,
        height: (1 + 2 * SUNK) * size,
        size,
        name,
        content: markup`<span class="${classes} codicon-modifier-${nameToken(modifier)}"></span>`,
      });
}
