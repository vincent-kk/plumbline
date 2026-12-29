import {
  escapeHtml,
  nameToken,
  piece,
  webAddress,
  type Html,
} from '@plumbline/core/tools/safe-text';
import { PULL_TEXT } from '#vscode/tools/pull-words';
import type { ShownPull } from '../../types/detailsModel';
import { drawButton } from './drawButton';
import { drawIcon } from './drawIcon';

/**
 * Draws the row of a pull request: its icon, its title, its number with its state, and the button
 * that opens it in the reviewer.
 * @param at - Its place among the pull requests, by which the host knows it.
 * @param more - A button that follows those of the row.
 */
export function drawPull(
  pull: ShownPull,
  at: number,
  more: Html = piece``,
): Html {
  const { canReview, icon, name, note, number } = pull;
  const { state = '', tail, tip, url } = pull;
  const address = url === undefined ? undefined : webAddress(url);
  const title = escapeHtml(tip);
  const face =
    address === undefined
      ? piece`<span class="name">${escapeHtml(name)}</span>`
      : piece`<a class="name" href="${address}" title="${title}">${escapeHtml(name)}</a>`;
  const { icon: reviewIcon, text } = PULL_TEXT.review;
  const review = canReview
    ? drawButton('reviewPull', drawIcon(reviewIcon), `${text} #${number}`, {
        look: 'tool',
        at,
      })
    : piece``;
  // A number alone leaves room for the state beside it, also in a narrow side bar.
  const look = name === `#${number}` ? piece`pull short` : piece`pull`;
  const doubt = note ? piece` ${drawIcon(note.icon, note.text)}` : piece``;
  return piece`<li><span class="mark ${nameToken(state)}">${drawIcon(icon)}</span><span class="${look}">${face}<span class="quiet">${escapeHtml(tail)}${doubt}</span></span>${review}${more}</li>`;
}
