import type { Sha } from '@plumbline/core/tools/git';
import { COMMIT_ACTS, type TextPart } from '#vscode/tools/commit-facts';
import {
  escapeHtml,
  piece,
  webAddress,
  type Html,
} from '@plumbline/core/tools/safe-text';
import { drawButton } from './drawButton';

/**
 * Draws a line of a message: a text with links to addresses, and buttons for local commits.
 * @param named - The commits that have a button, by the place the host knows them at.
 */
export function drawText(
  parts: readonly TextPart[],
  named: readonly Sha[],
): Html {
  const { text: name } = COMMIT_ACTS.actions.openCommit;
  const pieces = parts.map(({ text, url, commit }) => {
    const face = escapeHtml(text);
    const address = url === undefined ? undefined : webAddress(url);
    if (address !== undefined) {
      return piece`<a href="${address}" title="${address}">${face}</a>`;
    }
    return commit === undefined
      ? face
      : drawButton('openNamedCommit', face, name, {
          at: named.indexOf(commit),
        });
  });
  return piece`${pieces}`;
}
