/**
 * Makes what is sent of a text that the user wrote: without the empty lines before it and the room after it. The room before
 * its first line stays, since it can make code of it.
 */
export const sentText = (text: string): string =>
  text
    .replace(/\r\n?/g, '\n')
    .replace(/^(?:[^\S\n]*\n)+/, '')
    .trimEnd();
