import type { TraceCommand } from '../../types/command';

/** The end of a word that names lines, such as `:12` or `:12-40`. */
const LINES = /:(\d+)(?:-(\d+))?$/;

/**
 * Reads a file with its lines. Digits behind a colon are always lines, since hardly a file is named so.
 * @returns The file as it was written, and its lines when there are any; `undefined` for lines that cannot be.
 */
export function readPlace(
  word: string,
): Pick<TraceCommand, 'file' | 'lines'> | undefined {
  const found = LINES.exec(word);
  if (found === null) {
    return { file: word };
  }
  const from = Number(found[1]);
  const to = Number(found[2] ?? found[1]);
  const isPlace = found.index > 0 && from >= 1 && to >= from;
  return isPlace
    ? { file: word.slice(0, found.index), lines: { from, to } }
    : undefined;
}
