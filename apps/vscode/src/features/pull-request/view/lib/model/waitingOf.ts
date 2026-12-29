import type { PageModel } from './createPageModel';

/**
 * Counts what a press on `Send to GitHub` would send besides the message and the verdict.
 * @param isBehind - Newer commits are not shown. GitHub marks files at the newest one, so the marks stay then.
 */
export const waitingOf = (
  { all, comments }: PageModel['unsent'],
  isBehind: boolean,
): number => (isBehind ? comments : all);
