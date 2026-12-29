import { BAR_WORDS } from '#vscode/features/graph/view/constants/barWords';
import type { MenuItem } from '#vscode/features/graph/view/types/menuItem';
import { moveByOne } from '../../model/moveByOne';

/** What joins and moves commits, and how more of them are picked. */
export interface MovingNeeds {
  readonly onMove: (by: 1 | -1) => void;
  readonly onSquash: () => void;
  /** The name of the key that picks one more, such as `Ctrl`. */
  readonly commandKey: string;
}

/** Offers what joins and moves the picked commits, as far as they can be. */
export function movingItems(
  own: readonly number[],
  rows: readonly number[],
  { commandKey, onMove, onSquash }: MovingNeeds,
): readonly MenuItem[] {
  if (!rows.every((row) => own.includes(row))) {
    return [];
  }
  const move = (label: string, by: 1 | -1): MenuItem[] =>
    moveByOne(own, rows, by) === undefined
      ? []
      : [{ label, onPress: () => onMove(by) }];
  const joining: MenuItem = {
    ...{ label: `Squash ${rows.length} Commits…`, onPress: onSquash },
    icon: 'combine',
  };
  const [before, after] = BAR_WORDS.pickMore;
  const note: MenuItem = {
    ...{ label: `${before} ${commandKey} ${after}`, isNote: true },
  };
  return [
    ...(rows.length > 1 ? [joining] : []),
    ...move(BAR_WORDS.moveUp, -1),
    ...move(BAR_WORDS.moveDown, 1),
    ...(rows.length === 1 && own.length > 1 ? [note] : []),
  ];
}
