import { workedMs } from './workedMs';

/** So much more is given the second time. */
const LONGER = 4;
/**
 * What the growth of a work is held against: it is 4 where the work grows with what it is given, and 16 where it grows with the square
 * of it.
 */
export const TOO_FAST = 8;
/** Work this long is told well from none, also where the system counts it in steps of 16 ms. */
const ENOUGH_MS = 40;
/** Whatever else this process does only makes a time longer, so the shortest counts when the first ones look too far apart. */
const TRIES = 3;

/**
 * Tells how many times as long a work takes for four times as much. It is held against itself on the same machine and by the
 * time that the processor worked, so neither a slow computer nor a busy one matters.
 * @param prepare - Makes what is worked on, which is not counted, and gives the work.
 * @param size - How much the first time; so much that a work that grows too fast is slow by then.
 */
export function growthOf(
  prepare: (size: number) => () => unknown,
  size: number,
): number {
  const [small, large] = [prepare(size), prepare(LONGER * size)];
  const msOf = (work: () => unknown, times: number) => {
    const began = workedMs();
    for (let left = times; left > 0; left--) {
      work();
    }
    return workedMs() - began;
  };
  let times = 1;
  let once = msOf(small, times);
  while (once < ENOUGH_MS) {
    times *= 2;
    once = msOf(small, times);
  }
  let longer = msOf(large, times);
  for (let left = TRIES; left > 1 && longer / once >= TOO_FAST; left--) {
    once = Math.min(once, msOf(small, times));
    longer = Math.min(longer, msOf(large, times));
  }
  return longer / once;
}
