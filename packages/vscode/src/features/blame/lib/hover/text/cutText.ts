import { ELLIPSIS } from '@plumbline/core/tools/safe-text';
import { keepText } from './keepText';
import { textWidth } from './textWidth';

/** Cuts a text to a width, with an ellipsis where something is missing. */
export function cutText(text: string, width: number): string {
  const ellipsis = ELLIPSIS;
  return textWidth(text) <= width
    ? text
    : keepText(text, width - textWidth(ellipsis)) + ellipsis;
}
