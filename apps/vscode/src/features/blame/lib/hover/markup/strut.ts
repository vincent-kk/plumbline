import type { Markup } from '#vscode/features/blame/types/markup';
import { EMPTY_IMAGE } from './emptyImage';
import { markup } from './gates/markup';

/**
 * Holds a card at a width, in a paragraph of its own between two others, where it takes no height. VS Code gives a hover no more
 * width than its editor has, but for what cannot be broken.
 * @param width - In pixels.
 */
export const strut = (width: number): Markup =>
  markup`<img src="${EMPTY_IMAGE}" alt="" align="left" width="${width}" height="0">`;
