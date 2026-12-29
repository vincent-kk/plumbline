import { PRESENTATION } from '#vscode/apps/blame/constants/presentation';
import type { Letters } from '#vscode/apps/blame/types/hoverCard';
import { frameWidth } from './frameWidth';

/** How many letters of a fixed width fit in a row of a card. */
export const codeColumns = (letters: Letters): number =>
  Math.floor(frameWidth(letters) / PRESENTATION.hover.fixedLetterEm);
