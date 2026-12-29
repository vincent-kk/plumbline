import { COMMIT_TEXT } from '../../constants/commitText';

/**
 * Cuts the name of an author to the room that there is. The user's own name, which has the mark of `ownName`, is never cut: a word
 * stands for the whole of it where it is too long, since a piece of it beside the mark says less than the word alone.
 * @param cut - Cuts a name, and gives it back as it is when it has room.
 */
export function cutName(name: string, cut: (name: string) => string): string {
  const shown = cut(name);
  return shown !== name && name.endsWith(COMMIT_TEXT.youMark)
    ? COMMIT_TEXT.you
    : shown;
}
