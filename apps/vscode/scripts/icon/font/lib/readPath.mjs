import { arc, curve, line } from './segments.mjs';

/** How many numbers each command takes. */
const TAKES = { M: 2, L: 2, H: 1, V: 1, C: 6, A: 7, Z: 0 };

/**
 * Reads the data of a path.
 * @param data - Commands in capitals: `M`, `L`, `H`, `V`, `C`, `A` of a circle, `Z`.
 * @returns Its parts, each with its segments and whether it ends where it began.
 * @throws When there is another command.
 */
export function readPath(data) {
  const parts = [];
  let at = [0, 0];
  const add = (segment, end) => {
    // One without a length has no direction.
    if (Math.hypot(end[0] - at[0], end[1] - at[1]) > 0) {
      parts.at(-1).segments.push(segment);
    }
    at = end;
  };
  for (const [, command, rest] of data.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const takes = TAKES[command];
    const numbers = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    if (takes === undefined || numbers.length % (takes || 1) !== 0) {
      throw new Error(`the font cannot have "${command}${rest}" in a path`);
    }
    if (command === 'Z') {
      const { start } = parts.at(-1);
      add(line(at, start), start);
      parts.at(-1).isClosed = true;
    }
    for (let i = 0; i < numbers.length; i += takes) {
      const own = numbers.slice(i, i + takes);
      const end = own.slice(-2);
      if (command === 'M' && i === 0) {
        parts.push({ start: end, segments: [], isClosed: false });
        at = end;
      } else if (command === 'M' || command === 'L') {
        add(line(at, end), end);
      } else if (command === 'H') {
        add(line(at, [own[0], at[1]]), [own[0], at[1]]);
      } else if (command === 'V') {
        add(line(at, [at[0], own[0]]), [at[0], own[0]]);
      } else if (command === 'C') {
        add(curve(at, own.slice(0, 2), own.slice(2, 4), end), end);
      } else {
        const [rx, ry, , isLarge, isRight] = own;
        if (rx !== ry) {
          throw new Error('the font can have arcs of circles only');
        }
        add(arc(at, end, rx, isLarge === 1, isRight === 1), end);
      }
    }
  }
  return parts;
}
