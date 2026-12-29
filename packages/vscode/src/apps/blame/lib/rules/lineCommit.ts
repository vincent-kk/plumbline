import { type FileBlame, lineGroup } from '@plumbline/core/tools/blame-engine';
import type { Sha } from '@plumbline/core/tools/git';

/**
 * Finds the commit of a line in a table whose groups are in final line order.
 * @param line - The line, counted from 1.
 * @returns The commit, or `undefined` for a line outside the table.
 */
export function lineCommit(blame: FileBlame, line: number): Sha | undefined {
  return lineGroup(blame, line)?.commit;
}
