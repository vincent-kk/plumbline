import { contrastOf } from './ink/contrastOf';
import { readColor } from './ink/readColor';

/** The least contrast of a text with what is behind it. */
const LEAST = 4.5;

/**
 * Chooses what a text is written in on a color of a line: the better one of the theme's own two, or black or white
 * where neither can be read. One of these always can.
 * @param own - The colors of the theme for its ground and for its texts.
 */
export function readableInk(fill: string, own: readonly string[]): string {
  const pen = document.createElement('canvas').getContext('2d');
  if (pen === null) {
    return own[0] ?? '';
  }
  const behind = readColor(pen, fill);
  const best = (inks: readonly string[]) =>
    inks
      .map((ink) => ({
        ink,
        contrast: contrastOf(readColor(pen, ink), behind),
      }))
      .reduce((one, other) => (other.contrast > one.contrast ? other : one));
  const chosen = best(own);
  return chosen.contrast >= LEAST ? chosen.ink : best(['black', 'white']).ink;
}
