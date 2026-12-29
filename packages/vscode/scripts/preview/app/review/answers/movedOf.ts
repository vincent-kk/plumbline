import { file } from '../data/file';
import { fullId } from '../data/ids';
import type { MadeUpPull } from '../madeUpPull';

const FRAME = file(
  'src/doors/frame.ts',
  [],
  ['export const isFramed = (door: Door) => door.frame !== undefined;'],
);
const moved = new Map<MadeUpPull, MadeUpPull>();

/** Gives a made-up pull request with one more commit, which adds a file; the same one each time. */
export function movedOf(pull: MadeUpPull): MadeUpPull {
  const known = moved.get(pull);
  if (known !== undefined) {
    return known;
  }
  const { author, commits, files } = pull;
  const head = fullId('e7d20b6');
  const made: MadeUpPull = {
    ...{ ...pull, head, files: [...files, FRAME] },
    commits: [
      {
        ...{ id: head, title: 'Measure the frame of a door as well', author },
        ...{ days: 0, files: [FRAME] },
      },
      ...commits,
    ],
  };
  moved.set(pull, made);
  return made;
}
