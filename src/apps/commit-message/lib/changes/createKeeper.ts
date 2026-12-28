import {
  MOST_KEPT_OF_FILE,
  MOST_LINE_CHARACTERS,
} from '../../constants/limits';
import type { PatchLines } from '../../types/change';
import { createLineHider } from '../texts/createLineHider';

/** Keeps the lines of one file as they come. */
export interface Keeper extends PatchLines {
  /** @param line - One line of a patch, with the character that says what became of it. */
  take(line: string): void;
}

/**
 * Creates it.
 * @param room - How many characters may still be kept of all files; it is taken from.
 */
export function createKeeper(room: { left: number }): Keeper {
  const lines: string[] = [];
  const hide = createLineHider();
  let size = 0;
  let more = 0;
  let isCut = false;
  const cut = (line: string) => {
    if (line.length <= MOST_LINE_CHARACTERS) {
      return line;
    }
    isCut = true;
    return `${line.slice(0, MOST_LINE_CHARACTERS)} … (cut)`;
  };
  return {
    lines,
    get isCut() {
      return isCut;
    },
    get more() {
      return more;
    },
    take: (line) => {
      if (more > 0 || size > MOST_KEPT_OF_FILE || room.left <= 0) {
        more += 1;
        return;
      }
      // Half a token is not known as one, so the line is cut only then.
      const kept = cut(hide(line));
      lines.push(kept);
      size += kept.length + 1;
      room.left -= kept.length + 1;
    },
  };
}
