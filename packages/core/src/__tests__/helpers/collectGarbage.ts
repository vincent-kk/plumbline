import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';

setFlagsFromString('--expose-gc');
const collect: () => void = runInNewContext('gc');

/** Clears away what nobody holds, twice, since what goes the first time can have held something itself. */
export async function collectGarbage(): Promise<void> {
  for (let time = 0; time < 2; time++) {
    // What a promise or a weak reference holds goes only in a later turn.
    await new Promise((done) => setTimeout(done, 10));
    collect();
  }
}
