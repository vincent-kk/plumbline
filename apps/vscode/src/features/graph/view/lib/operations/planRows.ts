/** Rows that become one commit, or one that stays by itself, the oldest first. */
export interface PlannedGroup {
  readonly rows: readonly number[];
}

/** Where commits are put: into one, or beside it. */
export interface Place {
  readonly how: 'onto' | 'above' | 'below';
  readonly row: number;
}

/**
 * Plans the new order of the last commits of the current branch.
 * @param own - The rows of those that can be made again, from the top.
 * @param moving - Those that are put elsewhere.
 * @returns The commits from the first that changes its place, the oldest first; nothing when all
 *   would stay as it is.
 */
export function planRows(
  own: readonly number[],
  moving: readonly number[],
  { how, row }: Place,
): readonly PlannedGroup[] | undefined {
  const order = [...own].reverse();
  const joined = order.filter((one) => moving.includes(one) || one === row);
  const isPossible = [...moving, row].every((one) => own.includes(one));
  if (!isPossible || moving.includes(row) || moving.length === 0) {
    return undefined;
  }
  const alone = (rows: readonly number[]): PlannedGroup[] =>
    rows.map((one) => ({ rows: [one] }));
  const moved = alone(order.filter((one) => moving.includes(one)));
  const groups = order.flatMap((one): PlannedGroup[] => {
    if (one === row) {
      return {
        onto: [{ rows: joined }],
        // The oldest comes first here, so what lies above comes after.
        above: [...alone([one]), ...moved],
        below: [...moved, ...alone([one])],
      }[how];
    }
    return moving.includes(one) ? [] : alone([one]);
  });
  const changed = groups.findIndex(
    ({ rows }, at) => rows.length > 1 || rows[0] !== order[at],
  );
  return changed < 0 ? undefined : groups.slice(changed);
}
