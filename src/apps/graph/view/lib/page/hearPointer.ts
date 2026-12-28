import type { PickWay } from '../model/pickRows';
import type { RefLabel } from '../../types/refLabel';
import type { Picks } from '../model/createPicks';
import type { RowList } from './createRowList';
import type { Point } from '@apps/graph/view/types/point';

/** What a press on a row does. */
export interface PointerNeeds {
  readonly picks: Pick<Picks, 'picked'>;
  /** Picks a row in one of the ways, or says why not. */
  readonly onPick: (row: number, way: PickWay) => void;
  /** Whether the key is held that picks one more: Command on a Mac, else Control. */
  readonly isCommand: (event: MouseEvent) => boolean;
  readonly labelsOf: (row: number) => readonly RefLabel[];
  /** Whether the release is that of a drag, which is no press. */
  readonly hasDragged: () => boolean;
  readonly onToggle: (row: number) => void;
  readonly onPull: (row: number) => void;
  /** Opens the menu of a row, or of one of its references. */
  readonly onMenu: (
    row: number,
    label: RefLabel | undefined,
    point: Point,
  ) => void;
  readonly onSwitch: (label: RefLabel) => void;
}

const within = (target: EventTarget | null, selector: string) =>
  target instanceof Element ? target.closest<HTMLElement>(selector) : null;

/**
 * Hears the pointer on the rows: a press picks and opens, with Shift it picks up to the row and with
 * Command one more, on the number of a pull request it opens that, twice on a branch it switches to it,
 * and the right button opens the menu.
 */
export function hearPointer(
  { root, rowOf }: Pick<RowList, 'root' | 'rowOf'>,
  needs: PointerNeeds,
): void {
  const { isCommand, onPick, picks } = needs;
  const isPicked = (row: number) => picks.picked?.rows.includes(row) ?? false;
  const labelAt = (row: number, target: EventTarget | null) => {
    const at = within(target, '.ref')?.dataset.at;
    return at === undefined ? undefined : needs.labelsOf(row)[Number(at)];
  };
  root.addEventListener('mousedown', (event) => {
    const row = rowOf(event.target);
    if (row === undefined || event.button !== 0) {
      return;
    }
    const way = event.shiftKey
      ? 'up-to'
      : isCommand(event)
        ? 'toggle'
        : 'alone';
    // A press on one of several picked rows may begin to drag all of them.
    if (way !== 'alone' || !isPicked(row)) {
      onPick(row, way);
    }
  });
  root.addEventListener('click', (event) => {
    const { shiftKey, target } = event;
    const row = rowOf(target);
    const ref = within(target, '.ref');
    if (
      row === undefined ||
      shiftKey ||
      isCommand(event) ||
      needs.hasDragged()
    ) {
      return;
    }
    if (ref?.classList.contains('more')) {
      const { bottom: y, left: x } = ref.getBoundingClientRect();
      needs.onMenu(row, undefined, { x, y });
    } else if (within(target, '.pull') !== null) {
      needs.onPull(row);
    } else if (ref === null) {
      onPick(row, 'alone');
      needs.onToggle(row);
    }
  });
  root.addEventListener('dblclick', ({ target }) => {
    const row = rowOf(target);
    const label = row === undefined ? undefined : labelAt(row, target);
    if (label !== undefined) {
      needs.onSwitch(label);
    }
  });
  root.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    const { clientX: x, clientY: y, target } = event;
    const row = rowOf(target);
    if (row !== undefined) {
      if (!isPicked(row)) {
        onPick(row, 'alone');
      }
      needs.onMenu(row, labelAt(row, target), { x, y });
    }
  });
}
