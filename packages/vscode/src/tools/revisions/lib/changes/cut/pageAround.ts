import { OPENED_FILES_MAX } from '#vscode/tools/revisions/constants/openedFilesMax';
import type { FilePage } from '#vscode/tools/revisions/types/filePage';
import { pageFrom } from './pageFrom';

/**
 * Chooses the files that are opened side by side at a press: all of them, or as many as the limit allows, which follow each other in
 * their order.
 * @param path - The file in the middle of them, or as near to it as the ends allow; the first ones when it is not there.
 */
export function pageAround<T extends { readonly path: string }>(
  files: readonly T[],
  path: string | undefined,
  limit = OPENED_FILES_MAX,
): FilePage<T> {
  const at = files.findIndex((one) => one.path === path);
  const last = Math.max(files.length - limit, 0);
  const start = at === -1 ? 0 : at - Math.floor(limit / 2);
  return pageFrom(files, Math.min(Math.max(start, 0), last), limit);
}
