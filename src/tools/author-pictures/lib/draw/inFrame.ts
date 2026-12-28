import { AUTHOR_PICTURE } from '../../constants/authorPicture';

/** The width and height of a drawing in its own units, which a view stretches to its size. */
export const DRAWING_SIDE = 32;

/** The shape of a drawing, as `AUTHOR_PICTURE.frame` tells it. */
export interface PictureFrame {
  readonly corner: number;
  readonly edge: {
    readonly width: number;
    readonly color: string;
    readonly opacity: number;
  };
}

/**
 * Puts a drawing into the frame that every picture of an author has. Nothing else gives one a shape: neither the hover nor
 * a page does.
 * @param content - Elements of SVG that fill a square of `DRAWING_SIDE`. They load nothing: a drawing in a drawing may not.
 * @returns The whole, embedded in a `data:` address.
 */
export function inFrame(
  content: string,
  { corner, edge }: PictureFrame = AUTHOR_PICTURE.frame,
): string {
  const side = DRAWING_SIDE;
  const width = edge.width * side;
  // The line lies inside the shape, so its middle is half of its width from the edge.
  const line =
    width === 0
      ? ''
      : `<rect x="${width / 2}" y="${width / 2}" width="${side - width}" height="${side - width}" rx="${Math.max(0, corner * side - width / 2)}" fill="none" stroke="${edge.color}" stroke-opacity="${edge.opacity}" stroke-width="${width}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}"><clipPath id="frame"><rect width="${side}" height="${side}" rx="${corner * side}"/></clipPath><g clip-path="url(#frame)">${content}</g>${line}</svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}
