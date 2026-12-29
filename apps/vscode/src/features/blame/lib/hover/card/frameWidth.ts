import { PRESENTATION } from '#vscode/features/blame/constants/presentation';
import type { Letters } from '#vscode/features/blame/types/hoverCard';

/** The width of the lines of a card, in parts of the letters' size. */
export const frameWidth = ({ size }: Letters): number =>
  Math.min(PRESENTATION.hover.widthEm, PRESENTATION.hover.widestPx / size);
