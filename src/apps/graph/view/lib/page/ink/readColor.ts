import type { Color } from './contrastOf';

/**
 * Reads any color of CSS as the page would show it.
 * @param pen - That of a canvas of its own, whose first pixel is painted over.
 */
export function readColor(pen: CanvasRenderingContext2D, color: string): Color {
  pen.clearRect(0, 0, 1, 1);
  pen.fillStyle = color;
  pen.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = pen.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}
