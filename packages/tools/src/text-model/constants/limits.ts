/** How long a program may take. Policy values: a list took half a second and a text three. */
export const WAIT_MS = { list: 30_000, text: 60_000 } as const;

/** The most characters of one line of a program. An answer has some thousands, and a longer text than 512 MB cannot be held. */
export const LINE_MAX = 16 * 1024 * 1024;

/** How long a program has to end once its input is closed, and then once it was asked to. */
export const END_MS = { afterInput: 500, afterAsked: 2_000 } as const;

/** The most characters of what a program says of a failure. */
export const WORDS_MAX = 500;
