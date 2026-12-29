import type { Reader } from '#vscode/tools/page-messages';

/**
 * Reads one of the words of a type. Name the type at the call: the table then needs every word of it, while `oneOf`
 * compiles with one missing, and a message with that word would be dropped without a sign.
 */
export const wordOf =
  <W extends string>(words: Readonly<Record<W, true>>): Reader<W> =>
  (value) => {
    for (const word in words) {
      if (word === value) {
        return { value: word };
      }
    }
    return undefined;
  };
