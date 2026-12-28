import { readPath } from './readPath.mjs';

/** What the font can be made from; anything else would be left out without a word. */
const KNOWN = {
  svg: ['xmlns', 'viewBox'],
  path: [
    ...['d', 'fill', 'stroke', 'stroke-width', 'stroke-linecap'],
    'stroke-linejoin',
  ],
};

/** Reads the elements of a text of SVG with their attributes. */
const elementsOf = (text) =>
  [...text.matchAll(/<(\w+)((?:\s+[\w:-]+="[^"]*")*)\s*\/?>/g)].map(
    ([, name, attributes]) => ({
      name,
      values: Object.fromEntries(
        [...attributes.matchAll(/([\w:-]+)="([^"]*)"/g)].map(
          ([, key, value]) => [key, value],
        ),
      ),
    }),
  );

/**
 * Reads a drawing of an icon.
 * @param text - A square SVG of paths in one color, whose lines have round ends and corners.
 * @returns The square, and each path with the width of its line, 0 without one.
 * @throws When there is anything else in it.
 */
export function readDrawing(text) {
  const [svg, ...paths] = elementsOf(text);
  for (const { name, values } of [svg, ...paths]) {
    const strange = Object.keys(values).find(
      (key) => !KNOWN[name]?.includes(key),
    );
    if (KNOWN[name] === undefined || strange !== undefined) {
      throw new Error(`the font cannot have <${name}> ${strange ?? ''}`);
    }
  }
  const [x, y, width, height] = svg.values.viewBox.split(/\s+/).map(Number);
  if (width !== height) {
    throw new Error('the drawing is not square');
  }
  return {
    square: { x, y, side: width },
    shapes: paths.map(({ values }) => {
      const hasLine = (values.stroke ?? 'none') !== 'none';
      const shape = {
        parts: readPath(values.d),
        isFilled: values.fill !== 'none',
        lineWidth: hasLine ? Number(values['stroke-width'] ?? 1) : 0,
      };
      const isRound = shape.parts.every(({ isClosed }) =>
        isClosed
          ? values['stroke-linejoin'] === 'round'
          : values['stroke-linecap'] === 'round',
      );
      if (hasLine && !isRound) {
        throw new Error('a line has ends or corners that are not round');
      }
      return shape;
    }),
  };
}
