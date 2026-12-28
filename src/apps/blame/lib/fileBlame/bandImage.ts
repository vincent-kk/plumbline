import { PRESENTATION } from '../../constants/presentation';

/**
 * The band beside one line, as an image for the margin left of the line number. The image has
 * no size of its own, so it takes the height of the line it is drawn at.
 * @param color - A color as SVG writes it, such as `#ffa752`; an image knows no theme colors.
 * @param isBroken - Whether the band has gaps, as the one of uncommitted lines does.
 * @returns The data address of the image.
 */
export function bandImage(color: string, isBroken: boolean): string {
  const { width, inset, whole, broken } = PRESENTATION.band;
  const pieces = (isBroken ? broken : whole).map(
    ({ from, height }) =>
      `<rect x="100%" y="${from}%" width="${width}" height="${height}%" transform="translate(-${width + inset})"/>`,
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" fill="${color}">${pieces.join('')}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
