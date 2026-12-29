import type { Markup } from '#vscode/features/blame/types/markup';
import { escapeText } from './gates/escapeText';
import { markup } from './gates/markup';

/** Gives a piece a tooltip. */
export const withTip = (piece: Markup, tip: string): Markup =>
  markup`<span title="${escapeText(tip)}">${piece}</span>`;
