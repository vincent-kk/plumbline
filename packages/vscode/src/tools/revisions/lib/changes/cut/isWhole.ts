import type { PageRange } from '#vscode/tools/revisions/types/filePage';

/** Whether these are all files of the comparison. */
export const isWhole = ({ start, end, total }: PageRange): boolean =>
  start === 0 && end === total;
