/** The rows that are picked. */
export interface Picked {
  /** The one that keys start from; it may be beside those that are picked. */
  readonly row: number;
  /** From where a press with Shift picks. */
  readonly anchor: number;
  /** All of them, from the top. */
  readonly rows: readonly number[];
}

/**
 * How a row is picked: alone, with all commits of the branch up to it, in addition or not any more, or
 * not at all while the keys go there.
 */
export type PickWay = 'alone' | 'up-to' | 'toggle' | 'reach';

/**
 * Picks a row.
 * @param own - The rows of the commits that can be joined, from the top; no other is picked together.
 * @param from - What is picked now.
 * @returns Nothing when these cannot be picked together, and then all stays as it is.
 */
export function pickRows(
  own: readonly number[],
  row: number,
  way: PickWay = 'alone',
  from?: Picked,
): Picked | undefined {
  if (from === undefined || way === 'alone') {
    return { row, anchor: row, rows: [row] };
  }
  if (way === 'reach') {
    return { ...from, row };
  }
  if (![...from.rows, row].every((one) => own.includes(one))) {
    return undefined;
  }
  if (way === 'up-to') {
    const ends = [own.indexOf(from.anchor), own.indexOf(row)];
    const rows = own.slice(Math.min(...ends), Math.max(...ends) + 1);
    return { row, anchor: from.anchor, rows };
  }
  const rest = from.rows.filter((one) => one !== row);
  const isOff = rest.length < from.rows.length;
  // Something stays picked, since the keys and the menu are about it.
  return isOff && rest.length === 0
    ? from
    : {
        ...{ row, anchor: row },
        rows: isOff
          ? rest
          : own.filter((one) => one === row || rest.includes(one)),
      };
}
