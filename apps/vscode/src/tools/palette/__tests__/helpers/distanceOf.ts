/** Reads the channels of a color such as `#ffa752` as amounts of light from 0 to 1. */
const lightOf = (color: string) =>
  [1, 3, 5].map((at) => {
    const part = parseInt(color.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];

/** Gives a color its place in OKLab, where equal ways are about equal to the eye. */
const placeOf = (color: string): readonly [number, number, number] => {
  const [r, g, b] = lightOf(color);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

/**
 * Tells how far apart two colors are to the eye.
 * @param one - A color as `#rrggbb`, as the other one.
 * @returns 0 for the same color and 100 from black to white.
 */
export function distanceOf(one: string, other: string): number {
  const [a, b] = [placeOf(one), placeOf(other)];
  return 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
