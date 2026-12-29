import type { FilePage } from '#vscode/tools/revisions/types/filePage';

/** Takes the files from one on, as many as the limit allows. */
export function pageFrom<T>(
  files: readonly T[],
  start: number,
  limit: number,
): FilePage<T> {
  const page = files.slice(start, start + limit);
  return {
    ...{ files: page, start, end: start + page.length },
    total: files.length,
  };
}
