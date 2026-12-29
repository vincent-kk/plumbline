import type { Markup } from '#vscode/features/blame/types/markup';
import { EMPTY_IMAGE } from './emptyImage';
import { markup } from './gates/markup';

/** A gap of a known width in a row, in pixels. */
export const space = (width: number): Markup =>
  markup`<img src="${EMPTY_IMAGE}" alt="" width="${width}" height="1">`;
