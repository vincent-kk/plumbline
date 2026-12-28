import { DRAWING_SIDE, inFrame } from './inFrame';

/**
 * Draws the picture of an author.
 * @param image - The image, embedded. An address would show nothing.
 */
export const framedImage = (image: string): string =>
  inFrame(
    `<image href="${image}" width="${DRAWING_SIDE}" height="${DRAWING_SIDE}" preserveAspectRatio="xMidYMid slice"/>`,
  );
