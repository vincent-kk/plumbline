import { nameToken, piece } from '@plumbline/core/tools/safe-text';
import type { IconName } from './glyphs';

/**
 * How far an icon is let down so that what it draws has its middle where its box has it, in sixteenths of its size; less than 0 lifts
 * it. The font draws these half a sixteenth or more off the middle, which is seen beside a word. `loading` is not among them: it
 * draws a part of a circle and turns around the middle of its box.
 */
const SHIFTS = {
  check: 0.5,
  cloud: 1,
  'cloud-download': -0.5,
  comment: -0.5,
  'comment-discussion': -0.5,
  'file-media': -0.5,
  'folder-library': -1,
  regex: 0.5,
  repo: -0.5,
  'repo-pull': -0.5,
  'repo-push': -0.5,
  search: 0.5,
  trash: 0.5,
  warning: 0.5,
} as const satisfies Partial<Record<IconName, number>>;

/** Puts the icons of a page in the middle of their lines by what they draw, wherever one stands and whatever its size is. */
export const ICON_SHIFT_STYLE = Object.entries(SHIFTS).map(
  ([name, shift]) =>
    piece`.codicon-${nameToken(name)} { position: relative; top: ${shift / 16}em; }\n`,
);
