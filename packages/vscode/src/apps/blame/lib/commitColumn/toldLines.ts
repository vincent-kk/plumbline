import type { FileBlame } from '@plumbline/core/tools/blame-engine';
import type { Sha } from '@plumbline/core/tools/git';
import type { LineSpan } from '../../types/lineSpan';
import { lineCommit } from '../rules/lineCommit';

/** A line that tells of a commit, counted from 0: the first of the lines below each other that have it. */
export interface ToldLine {
  readonly line: number;
  readonly commit: Sha;
}

/**
 * Gives these lines in their order. Lines of one commit are told of once, also where blame has them in several groups.
 * @param table - The blame, in which lines can be missing; nothing while one is on its way.
 * @param windows - Where they are wanted.
 */
export function toldLines(
  table: FileBlame | undefined,
  windows: readonly LineSpan[],
): readonly ToldLine[] {
  const commitOf = (line: number) => table && lineCommit(table, line + 1);
  return windows.flatMap(({ end, start }) => {
    let above = commitOf(start - 1);
    return Array.from({ length: end - start + 1 }, (_, at) => {
      const line = start + at;
      const commit = commitOf(line);
      const isFirst = commit !== undefined && commit !== above;
      above = commit;
      return isFirst ? [{ line, commit }] : [];
    }).flat();
  });
}
