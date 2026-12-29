import { PRESENTATION } from '#vscode/apps/blame/constants/presentation';
import type { Letters } from '#vscode/apps/blame/types/hoverCard';

/** The width of the lines of a card, in parts of the letters' size. */
export const frameWidth = ({ size }: Letters): number =>
  Math.min(PRESENTATION.hover.widthEm, PRESENTATION.hover.widestPx / size);
