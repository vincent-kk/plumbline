/**
 * A word that needs no quotes: a comma makes two of one, `@` names a variable, and an option ends for it at a point or a colon.
 */
const PLAIN = /^(?:--?[\w-]+|[\w%+=:./][\w%+=:./-]*)$/;
/** All that end a text in quotes: it takes the round ones for straight ones. */
const QUOTES = /['\u{2018}-\u{201b}]/gu;

/** Writes a text in quotes, as PowerShell reads it wherever a value is wanted. */
export const powershellText = (text: string): string =>
  `'${text.replace(QUOTES, '$&$&')}'`;

/** Writes a word of a command so that PowerShell reads it as it is. */
export const powershellWord = (word: string): string =>
  PLAIN.test(word) ? word : powershellText(word);
