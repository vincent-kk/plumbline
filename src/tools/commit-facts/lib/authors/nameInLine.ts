import { COMMIT_TEXT } from '../../constants/commitText';

/**
 * Gives the name of an author for a text that shares its line with something else, the code or the status bar: a word for that of the
 * user, which has the mark of `ownName`, and any other as it is. The whole name takes the room of what the line has to say, and the user knows who they are.
 */
export const nameInLine = (name: string): string =>
  name.endsWith(COMMIT_TEXT.youMark) ? COMMIT_TEXT.you : name;
