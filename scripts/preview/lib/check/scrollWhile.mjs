import { setTimeout as pause } from 'node:timers/promises';
import { startScroll } from './startScroll.mjs';

/** The time between two things that come: several come while the scroll goes on. */
const EVERY_MS = 300;

/**
 * Scrolls a list down with one gesture, while something comes again and again.
 *
 * @param list - The selector of what scrolls.
 * @param come - Has it come.
 * @returns How far the list went that is on the page at the end.
 */
export async function scrollWhile(frame, list, by, come) {
  const placeOf = () => frame.locator(list).evaluate((one) => one.scrollTop);
  const before = await placeOf();
  const { over } = await startScroll(frame, list, by);
  let isOver = false;
  const gesture = over.finally(() => (isOver = true));
  while (!isOver) {
    await Promise.race([gesture, pause(EVERY_MS)]);
    await (isOver ? undefined : come());
  }
  await gesture;
  return (await placeOf()) - before;
}
