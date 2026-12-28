import { NOT_TOLD } from '../../constants/texts';
import type { FolderState } from '../../types/listed';
import { CHECKED } from './drawBox';

/**
 * Has the space bar tick the box of a row, as in every list with boxes, and tells of the box where the row is read out.
 * The row says itself when GitHub has not told: the box is only dashed then, and is not reached by the keys.
 */
export function tickBySpace(
  row: HTMLElement,
  state: FolderState['box'],
  tick: () => void,
): void {
  row.setAttribute('aria-checked', CHECKED[state]);
  if (state === 'unknown') {
    // It is read in place of the title, so it begins with that.
    row.setAttribute('aria-description', `${row.title}. ${NOT_TOLD}`);
  }
  row.addEventListener('keydown', (event) => {
    if (event.key === ' ') {
      event.preventDefault();
      tick();
    }
  });
}
