import type { Html } from '../../types/html';

/**
 * Joins what is written in the code itself with pieces that are safe already. It is not named
 * `html`, since the formatter breaks the lines of such a text, and the breaks would be drawn.
 */
export const piece = (
  texts: TemplateStringsArray,
  ...pieces: readonly (Html | number | readonly Html[])[]
): Html =>
  texts.reduce((all, text, at) => {
    const one = pieces[at - 1];
    return `${all}${Array.isArray(one) ? one.join('') : one}${text}`;
  }) as Html;
