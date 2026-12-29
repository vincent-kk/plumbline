import {
  escapeHtml,
  nameToken,
  piece,
  type Html,
} from '@plumbline/core/tools/safe-text';
import { GLYPHS } from '../../constants/glyphs';

/**
 * Draws an icon in the color of the text around it.
 * @param id - Its name. The page knows by it which one turns, so a modifier such as `~spin` says nothing here.
 * @param name - What it says; left out when a text beside it says the same.
 */
export function drawIcon(id: string, name?: string): Html {
  const [shape = ''] = id.split('~');
  const classes = piece`codicon codicon-${nameToken(shape)}`;
  const glyph = piece`&#x${nameToken(GLYPHS[shape] ?? '')};`;
  const label = escapeHtml(name ?? '');
  return name === undefined
    ? piece`<span class="${classes}" aria-hidden="true">${glyph}</span>`
    : piece`<span class="${classes}" role="img" aria-label="${label}" title="${label}">${glyph}</span>`;
}
