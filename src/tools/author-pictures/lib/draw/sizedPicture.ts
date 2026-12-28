/**
 * Writes a size into a picture, for a place that gives an image none and would draw it as large as it likes.
 * @param picture - As `inFrame` makes it.
 * @param side - The width and height in pixels.
 */
export function sizedPicture(picture: string, side: number): string {
  const [kind = '', drawing = ''] = picture.split(',');
  const sized = atob(drawing).replace(
    '<svg ',
    `<svg width="${side}" height="${side}" `,
  );
  return `${kind},${btoa(sized)}`;
}
