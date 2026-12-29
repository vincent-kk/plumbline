import { shownText } from './shownText';

const MARK = String.fromCodePoint(0xfffd);
/** Every space, every end of a line, and the pattern of Braille without a dot. */
const BLANK = new RegExp(`[\\p{Z}\\n\\t${String.fromCodePoint(0x2800)}]`, 'gu');
/** An open box, which is read as a space. */
const SPACE = String.fromCodePoint(0x2423);

/**
 * Makes the name of a branch, a tag or a remote readable as one name inside of a sentence. git allows
 * spaces that are not the usual one and characters without a width in a name.
 */
export const cleanName = (name: string): string =>
  shownText(name)
    .replace(BLANK, SPACE)
    .replace(/\p{Default_Ignorable_Code_Point}/gu, MARK);
