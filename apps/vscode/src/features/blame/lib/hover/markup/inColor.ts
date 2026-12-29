import type { Markup } from '#vscode/features/blame/types/markup';
import { markup } from './gates/markup';
import { nameToken } from './gates/nameToken';

/**
 * Draws a piece in a color of the theme.
 * @param color - The id of the color, as in the manifest.
 */
export const inColor = (color: string, piece: Markup): Markup =>
  markup`<span style="color:var(--vscode-${nameToken(color.replaceAll('.', '-'))});">${piece}</span>`;
