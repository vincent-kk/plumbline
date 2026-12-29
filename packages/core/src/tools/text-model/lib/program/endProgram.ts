import type { ChildProcess } from 'node:child_process';
import { endTree, isTreeAlive } from '#core/tools/platform';
import { END_MS } from '../../constants/limits';

/** How often it is looked at. */
const LOOK_MS = 25;

/**
 * Ends a program and what it started. It may be writing down a renewed sign-in, so its input is closed first, by which it
 * ends itself.
 */
export async function endProgram(child: ChildProcess): Promise<void> {
  child.stdin?.end();
  const until = Date.now() + END_MS.afterInput;
  while (Date.now() < until) {
    if (!isTreeAlive(child)) {
      return;
    }
    await new Promise((done) => setTimeout(done, LOOK_MS));
  }
  await endTree(child, END_MS.afterAsked, 'all');
}
