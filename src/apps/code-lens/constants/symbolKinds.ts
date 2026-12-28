/**
 * What a kind of symbol means for the code lenses (card `len-18`), by the values of `vscode.SymbolKind`, so that the rules
 * run without `vscode`; a window test checks that they equal the enum.
 */
export const SYMBOL_KINDS = {
  /** A function of an object or of a class. */
  method: 5,
  /** They have a lens, and what is inside of them is a part of them: `Method`, `Constructor`, `Function`. */
  functions: [5, 8, 11],
  /** They have one, and what they hold is looked at as well: `Class`, `Struct`. */
  classes: [4, 22],
  /** They have one, and what they hold is looked at where it can have a body: `Enum`, `Interface`. */
  types: [9, 10],
  /** They have one when they hold a function or name a type: `Property`, `Variable`, `Constant`. */
  holders: [6, 12, 13],
} as const satisfies Readonly<Record<string, number | readonly number[]>>;
