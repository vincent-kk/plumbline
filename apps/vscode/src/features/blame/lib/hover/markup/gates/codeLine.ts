import type { Markup } from '#vscode/features/blame/types/markup';

/**
 * Makes a line of code safe behind a sign in a fenced block, where nothing but the end of a line
 * has a meaning. Tabs are two spaces.
 */
export const codeLine = (code: string): Markup =>
  code
    .replaceAll('\t', '  ')
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu, '') as Markup;
