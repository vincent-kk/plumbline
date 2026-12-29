import type { RowPlace } from '../../types/listed';
import { keyMove } from '../model/rows/keyMove';

/** The rows that the keys move among. */
export interface MovedRows {
  readonly places: () => readonly RowPlace[];
  /** Gives the row that an element is, or -1. */
  readonly placeOf: (one: Element) => number;
  readonly focus: (place: number) => void;
}

/**
 * Moves the focus among the rows of a list by the arrows, and opens, folds and unfolds the row that has it.
 * @param list - What the rows are in.
 */
export function moveInRows(
  list: HTMLElement,
  { focus, placeOf, places }: MovedRows,
): void {
  list.addEventListener('keydown', (event) => {
    const { key, target } = event;
    const at = target instanceof HTMLElement ? placeOf(target) : -1;
    // A button is pressed by Enter without this.
    const isDone = key === 'Enter' && target instanceof HTMLButtonElement;
    const move = at < 0 || isDone ? undefined : keyMove(key, places(), at);
    if (move === undefined) {
      return;
    }
    event.preventDefault();
    if (move !== 'press') {
      focus(move);
    } else if (target instanceof HTMLElement) {
      target.click();
    }
  });
}
