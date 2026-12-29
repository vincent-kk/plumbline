import {
  colorName,
  nameToken,
  piece,
  type Html,
} from '@plumbline/core/tools/safe-text';

/**
 * Writes the style of kinds that have a color of the theme, such as the states of a pull request: a rule for each, by a class
 * of its name.
 * @param kinds - Each with the id of its color.
 * @param selects - What has the color, from the class; the element of that class itself when it is missing.
 */
export const colorRules = (
  kinds: Readonly<Record<string, { readonly color: string }>>,
  selects: (kind: Html) => Html = (kind) => kind,
): readonly Html[] =>
  Object.entries(kinds).map(
    ([name, { color }]) =>
      piece`${selects(piece`.${nameToken(name)}`)} { color: var(${colorName(color)}); }\n`,
  );
