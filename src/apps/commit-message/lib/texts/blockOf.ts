import type { Change, PatchLines } from '../../types/change';
import { quotedPath } from '../names/quotedPath';

/** Stands for the lines that are left out. */
const moreOf = (more: number) =>
  more > 0 ? [`… ${more} more line${more === 1 ? '' : 's'}`] : [];

/** Writes the lines of one file under its name. */
export const blockOf = (
  { path }: Pick<Change, 'path'>,
  { lines, more }: PatchLines,
): string => [`=== ${quotedPath(path)}`, ...lines, ...moreOf(more)].join('\n');

/** How many characters that takes, with the line end after it; none for a file without lines. */
export const sizeOf = (change: Change): number =>
  change.lines.length + change.more === 0
    ? 0
    : blockOf(change, change).length + 1;
