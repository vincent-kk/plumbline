import { OPENED_FILES_MAX } from '#vscode/tools/revisions/constants/openedFilesMax';
import type { FilePage, PageWay } from '#vscode/tools/revisions/types/filePage';
import { pageFrom } from './pageFrom';

/**
 * Takes the files before or after those that are open. It begins at a multiple of the limit, wherever the open ones begin, so that the
 * same pages come on the way back; some files can be open again then, and none is left out.
 * @param start - The place of the first one that is open.
 * @returns The first or the last page when there is none on that side, as when a filter hides more files than before.
 */
export function turnPage<T>(
  files: readonly T[],
  start: number,
  way: PageWay,
  limit = OPENED_FILES_MAX,
): FilePage<T> {
  const last = Math.max(Math.ceil(files.length / limit) - 1, 0);
  const wanted =
    way === 'next'
      ? Math.floor(start / limit) + 1
      : Math.ceil(start / limit) - 1;
  return pageFrom(files, Math.min(Math.max(wanted, 0), last) * limit, limit);
}
