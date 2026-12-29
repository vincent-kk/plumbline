/** A word that no shell reads as anything else; zsh takes one that begins with `=` for the place of a program. */
const PLAIN = /^[\w@%+:,./-][\w@%+=:,./-]*$/;

/** Writes a word so that sh, bash and zsh read it as it is. */
export const posixWord = (word: string): string =>
  PLAIN.test(word) ? word : `'${word.replaceAll("'", String.raw`'\''`)}'`;
