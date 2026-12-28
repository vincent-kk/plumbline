declare const SAFE: unique symbol;

/**
 * Markdown with HTML that may be shown in a hover that runs commands. Only the functions in
 * `lib/hover/markup/gates/` make it from a plain text, so a text that went past them does not
 * compile.
 */
export type Markup = string & { readonly [SAFE]: true };
