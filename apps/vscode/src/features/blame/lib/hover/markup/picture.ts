import type { Letters } from '#vscode/features/blame/types/hoverCard';
import type { Markup } from '#vscode/features/blame/types/markup';
import { encodeAddress } from './gates/encodeAddress';
import { markup } from './gates/markup';
import { liftBox } from './utils/liftBox';

/**
 * Puts the picture of an author in the middle of its line. How it looks is for `author-pictures` alone.
 * @param image - As the pull requests give it.
 * @param side - The width and height in pixels.
 */
export function picture(
  image: string,
  side: number,
  { size }: Letters,
): Markup {
  return liftBox({
    classes: markup`codicon codicon-picture`,
    height: side,
    size,
    name: '',
    content: markup`<img src="${encodeAddress(image)}" alt="" align="top" width="${side}" height="${side}">`,
  });
}
