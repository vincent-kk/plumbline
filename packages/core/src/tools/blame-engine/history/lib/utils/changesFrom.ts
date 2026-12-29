import { RENAMED_OR_COPIED } from '../../constants/changeLetters';
import type { PathChange } from '../../types/sideWalk';

/** A letter for a change, on a line of its own after the fields of a commit; a similarity can follow it. */
const CHANGE = /^\n?([A-Z])\d*$/;

/**
 * Reads the changes of one commit in the output of `--name-status -z`. There are several where the name that git was
 * asked for is or was a folder: then it tells of all that lies below it too.
 * @param fields - The output, cut at each NUL.
 * @param from - Where the first change would be.
 * @returns None when something else is there.
 */
export function changesFrom(
  fields: readonly string[],
  from: number,
): readonly PathChange[] {
  const changes: PathChange[] = [];
  for (let at = from; ;) {
    const [, letter] = CHANGE.exec(fields[at] ?? '') ?? [];
    if (letter === undefined) {
      return changes;
    }
    const count = RENAMED_OR_COPIED.includes(letter) ? 2 : 1;
    changes.push({ letter, paths: fields.slice(at + 1, (at += 1 + count)) });
  }
}
