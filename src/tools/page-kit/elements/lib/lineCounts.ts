import { element } from './element';

/**
 * Draws how many lines were added and removed, as every list of files does. Zero is left out: in a list the eye looks for what
 * changed, and most files have lines of one kind alone. `COUNTS_STYLE` has its look.
 * @param added - Missing like the other where nothing can be counted, as in a binary file.
 */
export const lineCounts = (added = 0, removed = 0): HTMLElement =>
  element(
    'span',
    { class: 'line-counts' },
    ...(added > 0 ? [element('span', { class: 'plus' }, `+${added}`)] : []),
    ...(removed > 0
      ? [element('span', { class: 'minus' }, `−${removed}`)]
      : []),
  );
