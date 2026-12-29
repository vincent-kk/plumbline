import type { FileChange } from '../../types/history';

/**
 * Tells whether a git with one name for all sides may have left something out of its list: only when the file had another
 * name. The list tells of that itself, or it is whole and does not lead to the commit that added the file: a merge that
 * renamed it is not in the list.
 * @param limit - The list has one commit more than this when there are others.
 */
export function mayMissSide(
  changes: readonly FileChange[],
  limit: number,
): boolean {
  const isRenamed = changes.some(
    ({ path, previous }) =>
      path !== undefined && previous !== undefined && previous.path !== path,
  );
  const last = changes.at(-1);
  const isWhole = changes.length <= limit;
  const isTracedBack = last !== undefined && last.previous === undefined;
  return isRenamed || (isWhole && !isTracedBack);
}
