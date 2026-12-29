import type { Markup } from '#vscode/features/blame/types/markup';
import { markup } from './gates/markup';

/** Joins pieces with another one between them. */
export const joinMarkup = (
  pieces: readonly Markup[],
  between: Markup = markup``,
): Markup =>
  pieces.reduce(
    (all, piece, at) => (at === 0 ? piece : markup`${all}${between}${piece}`),
    markup``,
  );
