import type { Markup } from '#vscode/features/blame/types/markup';

/** Every sign of ASCII that Markdown, HTML or an icon of VS Code can be written with. */
const SIGNS = /[!-/:-@[-`{-~]/g;

/**
 * Makes a plain text safe anywhere in a hover, in a line or as a tooltip. Each sign becomes an
 * entity, because the text is read three times: as Markdown, as HTML, and for `$(name)`, which
 * VS Code draws as an icon in the finished HTML, inside attributes too. A backslash would hold
 * for the first reading only.
 */
export const escapeText = (text: string): Markup =>
  text
    .replace(/\p{Cc}/gu, ' ')
    .replace(SIGNS, (sign) => `&#${sign.charCodeAt(0)};`) as Markup;
