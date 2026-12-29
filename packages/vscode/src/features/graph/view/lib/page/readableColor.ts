import { contrastOf } from './ink/contrastOf';
import { readColor } from './ink/readColor';

/** The least contrast of a line or a dot with what is behind it, as for an icon. */
const LEAST = 3;
const STEPS = 10;

/**
 * Brings a color of the theme so far toward that of its texts that a line of it can be told from
 * what is behind it; a theme chooses these colors for charts and not for thin lines.
 */
export function readableColor(
  color: string,
  behind: string,
  text: string,
): string {
  const pen = document.createElement('canvas').getContext('2d');
  if (pen === null) {
    return color;
  }
  const [from, back, to] = [color, behind, text].map((one) =>
    readColor(pen, one),
  );
  if (from === undefined || back === undefined || to === undefined) {
    return color;
  }
  for (let step = 0; step <= STEPS; step++) {
    const part = step / STEPS;
    const mix = (at: 0 | 1 | 2) =>
      Math.round(from[at] + (to[at] - from[at]) * part);
    const mixed = [mix(0), mix(1), mix(2)] as const;
    if (contrastOf(mixed, back) >= LEAST) {
      return `rgb(${mixed.join(' ')})`;
    }
  }
  return text;
}
