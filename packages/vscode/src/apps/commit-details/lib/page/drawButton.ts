import {
  escapeHtml,
  nameToken,
  piece,
  type Html,
} from '@plumbline/core/tools/safe-text';
import type { ActName } from '../../types/pageMessage';

/**
 * Draws a button that asks the host for an act.
 * @param face - What is shown of it.
 * @param name - What it does; also its name when its face is an icon alone.
 * @param at - Which of the commits that the message names.
 */
export function drawButton(
  act: ActName,
  face: Html,
  name: string,
  { look = 'link', at }: { readonly look?: string; readonly at?: number } = {},
): Html {
  const place = at === undefined ? piece`` : piece` data-at="${at}"`;
  const label = escapeHtml(name);
  const named = look === 'tool' ? piece` aria-label="${label}"` : piece``;
  return piece`<button class="${nameToken(look)}" data-act="${nameToken(act)}"${place} title="${label}"${named}>${face}</button>`;
}
