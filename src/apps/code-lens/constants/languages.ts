/** The languages in which VS Code gives a selector as a class. */
const STYLES: readonly string[] = ['css', 'scss', 'less'];

/** Those whose code is JavaScript or TypeScript, or has it in the part with the declarations. */
const SCRIPTS: readonly string[] = [
  ...['javascript', 'javascriptreact', 'typescript', 'typescriptreact'],
  ...['vue', 'svelte', 'astro'],
];

/** What a language means for the declarations that get code lenses (card `len-18`), by its id in VS Code. */
export const languageTraits = (languageId: string) => ({
  /** A class is a selector, which gets none. */
  hasSelectors: STYLES.includes(languageId),
  /**
   * The code of a variable tells what it holds. In another language the same signs mean something else, and the methods of an
   * enum or an interface can have bodies.
   */
  isScript: SCRIPTS.includes(languageId),
});
