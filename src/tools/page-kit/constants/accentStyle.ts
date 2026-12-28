import { ACCENT_COLOR } from '@tools/palette';
import { colorName, piece } from '@tools/safe-text';

/** The color of the product as a style takes it, for what says where the user is and what is new. */
export const ACCENT_STYLE = piece`var(${colorName(ACCENT_COLOR)})`;
