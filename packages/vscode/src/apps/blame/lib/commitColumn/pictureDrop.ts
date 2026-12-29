import type { Letters } from '../../types/hoverCard';

/** How far the middle of a capital is above the line on which the letters stand, in parts of their size. */
const CAPITAL_MIDDLE = 0.36;

/**
 * How many pixels a picture in a line of code reaches below the line on which the letters stand, so that its middle is beside
 * theirs. It is a whole number, or the picture would be blurred.
 * @param side - The height of the picture.
 */
export const pictureDrop = ({ size }: Letters, side: number): number =>
  Math.max(0, Math.round(side / 2 - size * CAPITAL_MIDDLE));
