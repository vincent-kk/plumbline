import type { RowPlace } from '#vscode/features/pull-request/view/types/listed';

/**
 * Tells what a key does in a list, as in every tree of VS Code.
 * @param at - The row that has the focus.
 * @returns The row that gets it, `press` for a press on the one that has it, or nothing for a key that is not of the list.
 */
export function keyMove(
  key: string,
  rows: readonly RowPlace[],
  at: number,
): number | 'press' | undefined {
  const last = rows.length - 1;
  const { isOpen, level = 0 } = rows[at] ?? {};
  switch (key) {
    case 'ArrowDown':
      return Math.min(last, at + 1);
    case 'ArrowUp':
      return Math.max(0, at - 1);
    case 'Home':
      return 0;
    case 'End':
      return last;
    case 'Enter':
      return 'press';
    case 'ArrowRight':
      return isOpen
        ? Math.min(last, at + 1)
        : isOpen === false
          ? 'press'
          : undefined;
    case 'ArrowLeft': {
      if (isOpen) {
        return 'press';
      }
      const folder = rows.findLastIndex(
        (row, place) => place < at && row.level < level,
      );
      return folder < 0 ? undefined : folder;
    }
    default:
      return undefined;
  }
}
