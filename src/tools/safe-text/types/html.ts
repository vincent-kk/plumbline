declare const SAFE: unique symbol;

/** HTML that may be put into the page. Only `lib/gates` makes it from a plain text. */
export type Html = string & { readonly [SAFE]: true };
