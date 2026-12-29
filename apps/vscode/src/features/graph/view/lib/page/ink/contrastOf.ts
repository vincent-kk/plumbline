/** The red, the green and the blue of a color, each up to 255. */
export type Color = readonly [number, number, number];

const luminance = (color: Color) => {
  const [r, g, b] = color.map((part) => {
    const share = part / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
};

/** Gives how well one color can be told from another, from 1 to 21, after WCAG 2. */
export function contrastOf(a: Color, b: Color): number {
  const [low = 0, high = 0] = [luminance(a), luminance(b)].sort(
    (x, y) => x - y,
  );
  return (high + 0.05) / (low + 0.05);
}
