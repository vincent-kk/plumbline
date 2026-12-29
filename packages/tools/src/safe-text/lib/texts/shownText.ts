/** Stands where a character was that is not shown. */
const MARK = String.fromCodePoint(0xfffd);

/**
 * Makes a text of somebody else show what it holds: a character that controls a terminal or turns the
 * direction of writing becomes a mark. Line ends and tabs stay.
 */
export const shownText = (text: string): string =>
  text.replace(/[^\P{Cc}\n\t]|\p{Bidi_Control}/gu, MARK);
