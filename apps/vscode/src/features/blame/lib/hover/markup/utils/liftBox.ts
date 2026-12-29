import type { Markup } from '#vscode/features/blame/types/markup';
import { EMPTY_IMAGE } from '../emptyImage';
import { escapeText } from '../gates/escapeText';
import { markup } from '../gates/markup';

/**
 * VS Code puts the middle of an icon at the middle of the small letters, which is this part of
 * the letters' size below the middle of the line.
 */
const DROP = 0.108;

/** What stands in a box, and how large. */
export interface Lifted {
  /** The classes VS Code allows: a codicon, or one that names none, for a picture. */
  readonly classes: Markup;
  /** The height of the content in pixels. */
  readonly height: number;
  /** The size of the letters of the row. */
  readonly size: number;
  /** The name for screen readers; empty when a text beside it says the same. */
  readonly name: string;
  readonly content?: Markup;
}

/** Makes the box higher than its content, which lifts the content to the middle of the line. */
export function liftBox({
  classes,
  height,
  size,
  name,
  content = markup``,
}: Lifted): Markup {
  const whole = Number((height + 2 * DROP * size).toFixed(1));
  return markup`<span class="${classes}">${content}<img src="${EMPTY_IMAGE}" alt="${escapeText(name)}" align="top" width="0" height="${whole}"></span>`;
}
