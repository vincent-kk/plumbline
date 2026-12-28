import { rmSync, statSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import { parseLines } from './parseLines';

/** How long a file stays in which nothing waits any more: another window can be about to write into it. */
const KEPT_MS = 24 * 60 * 60 * 1000;

/**
 * Removes a file of operations a day after the last one, unless a line of it was cut. It fails when the file cannot be read
 * or removed.
 * @param isDone - Tells by the operations whether the file may go.
 */
export async function removeOldFile(
  file: string,
  isDone: (operations: readonly unknown[]) => boolean,
): Promise<void> {
  const { isWhole, values } = parseLines(await fs.readFile(file, 'utf8'));
  if (!isWhole || !isDone(values)) {
    return;
  }
  // What another window has written since it was read keeps it. Nothing waits in between, or that could come after the look.
  const { mtimeMs } = statSync(file);
  if (Date.now() - mtimeMs > KEPT_MS) {
    rmSync(file, { force: true });
  }
}
