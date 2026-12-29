/** What stands for the rest of a text. */
const ELLIPSIS = '\u2026';

/** Cuts a text that somebody else wrote where it is longer than the page is told, and marks the cut. */
export const cutText = (text: string, most: number): string =>
  text.length > most ? `${text.slice(0, most - 1)}${ELLIPSIS}` : text;
