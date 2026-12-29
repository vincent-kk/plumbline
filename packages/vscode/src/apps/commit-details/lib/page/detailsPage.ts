import { escapeHtml, piece, type Html } from '@plumbline/core/tools/safe-text';
import { SIDE_BAR } from '../../constants/presentation';
import type { DetailsModel } from '../../types/detailsModel';
import { drawCommit } from './drawCommit';
import { drawIcon } from './drawIcon';

/** Draws what `Commit Details` shows; nothing while it waits, which the view's progress bar tells. */
export function detailsPage(model: DetailsModel): Html {
  switch (model.kind) {
    case 'commit':
      return drawCommit(model);
    case 'waiting':
      return piece``;
    case 'empty':
      return piece`<p>${escapeHtml(SIDE_BAR.panel.empty)}</p>`;
    case 'note':
      return piece`<p class="note">${drawIcon(model.icon)}<span>${escapeHtml(model.text)}</span></p>`;
  }
}
