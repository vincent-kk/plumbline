import { ELLIPSIS } from '../../constants/ellipsis';
import { columnsOf } from './columnsOf';

/** Cuts a text to a number of columns, with an ellipsis where something is missing. */
export function cutColumns(text: string, columns: number): string {
  let taken = 0;
  let cut = '';
  let before = '';
  for (const letter of text) {
    taken += columnsOf(letter);
    if (taken > columns) {
      return before + ELLIPSIS;
    }
    // The last column is kept for the ellipsis, in case more follows.
    before = taken < columns ? cut + letter : before;
    cut += letter;
  }
  return text;
}
