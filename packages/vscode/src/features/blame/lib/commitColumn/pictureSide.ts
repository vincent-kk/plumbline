import { AUTHOR_PICTURE } from '#vscode/tools/author-pictures';
import type { Letters } from '../../types/hoverCard';

/**
 * How much of the letters' size stands above the middle of a line and not below it, at least: the letters of code reach further
 * up from where they stand than down.
 */
const ABOVE_MIDDLE = 0.5;

/**
 * The width and height in pixels of a picture in a line of code. It stands where the letters stand, so one that is higher than the
 * room above that would push the code of its line down.
 */
export const pictureSide = ({ line, size }: Letters): number =>
  Math.floor(
    Math.min(
      size * AUTHOR_PICTURE.sides.codeEm,
      (line + size * ABOVE_MIDDLE) / 2,
    ),
  );
