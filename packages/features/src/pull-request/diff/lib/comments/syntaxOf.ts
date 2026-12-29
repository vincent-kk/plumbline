import type { CommentSyntax } from '../../types/commentSyntax';

/**
 * Gives how the comments of a file are written, by its ending in any case.
 * @param languages - Of two with the same ending the last counts, which is the one that the user added.
 * @returns Nothing for a language that is not among them.
 */
export function syntaxOf(
  languages: readonly CommentSyntax[],
  name: string,
): CommentSyntax | undefined {
  const lower = name.toLowerCase();
  return languages.findLast(({ endings }) =>
    endings.some((ending) => lower.endsWith(ending.toLowerCase())),
  );
}
