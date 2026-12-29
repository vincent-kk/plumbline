import type {
  Listed,
  ListedRow,
} from '#vscode/features/pull-request/view/types/listed';

/** Gives the rows from the first to the last, without what is in a folded folder. */
export function listRows(
  items: readonly Listed[],
  folded: ReadonlySet<string>,
): readonly ListedRow[] {
  const rows: ListedRow[] = [];
  const add = (beside: readonly Listed[], level: number) =>
    beside.forEach((item, at) => {
      const row = { item, level, place: at + 1, among: beside.length };
      if (!('children' in item)) {
        rows.push(row);
        return;
      }
      const isOpen = !folded.has(item.path);
      rows.push({ ...row, isOpen });
      if (isOpen) {
        add(item.children, level + 1);
      }
    });
  add(items, 1);
  return rows;
}
