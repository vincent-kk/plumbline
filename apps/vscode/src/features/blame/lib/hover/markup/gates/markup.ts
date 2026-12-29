import type { Markup } from '#vscode/features/blame/types/markup';

/** Joins what is written in the code itself with pieces that are safe already. */
export const markup = (
  texts: TemplateStringsArray,
  ...pieces: readonly (Markup | number)[]
): Markup =>
  texts.reduce((all, text, at) => `${all}${pieces[at - 1]}${text}`) as Markup;
