import type { LineEdit } from '#core/tools/blame-engine/types/lineEdit';

/** Edits that can be done together. */
export interface JoinedEdits {
  /** Edits of the text before all of them that do not meet, the lowest first. */
  readonly joined: readonly LineEdit[];
  /** How many of the given edits they are. */
  readonly taken: number;
}

/** Joins an edit with the one before it whose lines it reaches into; it begins no lower than that. */
const joinTwo = (before: LineEdit, edit: LineEdit): LineEdit => {
  const over = edit.start + edit.removed - before.start;
  return {
    start: edit.start,
    // It takes lines that the edit before put in, and only then those below them.
    removed:
      edit.removed -
      over +
      before.removed +
      Math.max(0, over - before.inserted),
    inserted: edit.inserted + Math.max(0, before.inserted - over),
  };
};

/**
 * Takes edits from the beginning of a list as long as each begins no lower than the one before it.
 * @param edits - Each in the coordinates the previous ones left. `start` and `removed` are clamped to the
 *   lines there are then; negative values count as 0.
 * @param lineCount - The lines before the first edit.
 */
export function joinUpwards(
  edits: readonly LineEdit[],
  lineCount: number,
): JoinedEdits {
  const joined: LineEdit[] = [];
  let count = lineCount;
  let taken = 0;
  for (const given of edits) {
    const start = Math.max(0, Math.min(given.start, count));
    const removed = Math.max(0, Math.min(given.removed, count - start));
    let edit = { start, removed, inserted: Math.max(0, given.inserted) };
    let last = joined.at(-1);
    if (last !== undefined && start > last.start) {
      break;
    }
    count += edit.inserted - removed;
    while (last !== undefined && edit.start + edit.removed > last.start) {
      edit = joinTwo(last, edit);
      joined.pop();
      last = joined.at(-1);
    }
    joined.push(edit);
    taken += 1;
  }
  return { joined, taken };
}
