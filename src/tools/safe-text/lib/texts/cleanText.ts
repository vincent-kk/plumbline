/**
 * Makes one line of a text somebody else wrote: control characters and those that turn the
 * direction of writing go, because they could make a text read as another one.
 */
export const cleanText = (text: string): string =>
  text
    .replace(/\s+/g, ' ')
    .replace(/[\p{Cc}\p{Bidi_Control}]/gu, '')
    .trim();
