/** The most characters of a name that the user can have chosen. */
const MOST_CHARACTERS = 40;

/** Cuts a name that a program or a server gave to what a name needs, so that no address or line can stand in the log. */
export const nameInLog = (name: string): string =>
  name.replace(/[^\w.-]/g, '_').slice(0, MOST_CHARACTERS);
