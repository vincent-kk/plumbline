import { setTimeout as pause } from 'node:timers/promises';

/** How long the gesture takes. */
const SCROLL_MS = 2000;
/** How often the place of a list is asked for: it is another one for a moment when an answer is drawn. */
const TIMES = 20;

/**
 * Begins to scroll a list down with one gesture that is not interrupted, as two fingers on a trackpad do. Setting `scrollTop`
 * would not show what becomes of a gesture whose element was replaced.
 *
 * @param list - The selector of what scrolls.
 * @returns Ends the gesture's session once it is over.
 */
export async function startScroll(frame, list, by) {
  const speed = (by * 1000) / SCROLL_MS;
  let box = null;
  for (let time = 0; box === null && time < TIMES; time += 1) {
    await pause(time === 0 ? 0 : 50);
    box = await frame.locator(list).boundingBox();
  }
  const { height, width, x, y } = box;
  const session = await frame.page().context().newCDPSession(frame.page());
  const gesture = session.send('Input.synthesizeScrollGesture', {
    ...{ x: x + width / 2, y: y + height / 2, yDistance: -by, speed },
    ...{ gestureSourceType: 'mouse', preventFling: true },
  });
  return { over: gesture.finally(() => session.detach()) };
}
