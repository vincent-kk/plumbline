import type { Markup } from '#vscode/features/blame/types/markup';
import { encodeAddress } from './gates/encodeAddress';
import { escapeText } from './gates/escapeText';
import { markup } from './gates/markup';

/**
 * Makes a link.
 * @param face - What is shown of it.
 * @param address - Where it leads.
 * @param tip - The tooltip.
 */
export const pageLink = (face: Markup, address: string, tip: string): Markup =>
  markup`[${face}](${encodeAddress(address)} "${escapeText(tip)}")`;
