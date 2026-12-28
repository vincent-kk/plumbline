import { outlines } from './outlines.mjs';
import { readDrawing } from './readDrawing.mjs';
import { SIDE, writeTrueType } from './writeTrueType.mjs';

/** Gives an outline in whole units of the font, whose heights go up, without points that fall together. */
const inUnits = (points, { side, x, y }) =>
  points
    .map(({ isOn, place }) => ({
      ...{ isOn, x: Math.round(((place[0] - x) / side) * SIDE) },
      y: Math.round((1 - (place[1] - y) / side) * SIDE),
    }))
    .filter((one, at, all) => {
      const last = all.at(at - 1);
      return one.x !== last.x || one.y !== last.y || one.isOn !== last.isOn;
    });

/**
 * Makes the font of the extension's own icons.
 * @param family - The name of the font.
 * @param icons - The character of each icon and its drawing, a text of SVG.
 * @returns The bytes of a TrueType font, the same ones for the same icons.
 * @throws When a drawing has something that the font cannot have.
 */
export function makeIconFont(family, icons) {
  const glyphs = icons.map(({ character, drawing }) => {
    const { shapes, square } = readDrawing(drawing);
    return {
      character,
      outlines: shapes
        .flatMap((shape) => outlines(shape))
        .map((outline) => inUnits(outline, square)),
    };
  });
  return writeTrueType(
    family,
    glyphs.toSorted((a, b) => a.character - b.character),
  );
}
