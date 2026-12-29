/** Gives a text without what can change on its way to GitHub: the ends of its lines, and the empty room around it. */
export const plainText = (text: string): string =>
  text.replace(/\r\n?/g, '\n').trim();
