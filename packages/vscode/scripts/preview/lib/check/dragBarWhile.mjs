/* global CSSStyleSheet -- what is given to `evaluate` runs in the page */
import { setTimeout as pause } from 'node:timers/promises';

/** So often the hand moves, and something comes after each time. */
const STEPS = 8;
const STEP_MS = 100;
/** A bar with a place of its own: that of macOS lies over the content, and is there only for a moment. */
const BAR = `
  * { scrollbar-color: auto !important; }
  ::-webkit-scrollbar { width: 14px; }
  ::-webkit-scrollbar-thumb { min-height: 40px; background: gray; }`;

/**
 * Drags the scroll bar of a list from its top to its end, while something comes from the moment on in which it is held.
 *
 * @param list - The selector of what scrolls.
 * @param come - Has it come.
 * @returns What is wrong with the list at the end, before the bar is let go of.
 */
export async function dragBarWhile(frame, list, come) {
  const { mouse } = frame.page();
  const scroller = frame.locator(list);
  await scroller.evaluate((_, rules) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(rules);
    document.adoptedStyleSheets.push(sheet);
  }, BAR);
  const wide = await scroller.evaluate(
    (one) => one.offsetWidth - one.clientWidth,
  );
  if (wide === 0) {
    return `"${list}" has no bar`;
  }
  const { height, width, x, y } = await scroller.boundingBox();
  const at = x + width - wide / 2;
  await mouse.move(at, y + 10);
  await mouse.down();
  for (let step = 1; step <= STEPS; step += 1) {
    await come();
    await mouse.move(at, y + 10 + (height * step) / STEPS);
    await pause(STEP_MS);
  }
  const { below, isEmpty, room } = await scroller.evaluate((one) => {
    const { bottom, left, top } = one.getBoundingClientRect();
    const middle = document.elementFromPoint(left + 40, (top + bottom) / 2);
    return {
      below: one.scrollHeight - one.clientHeight - one.scrollTop,
      room: one.clientHeight,
      isEmpty: middle?.closest('.row') === null,
    };
  });
  await mouse.up();
  // A pixel of the bar is many of a long list.
  return below >= room
    ? `${below} of the list are below when its bar is at the end`
    : isEmpty
      ? 'the rows at the end are not drawn while the bar is held'
      : undefined;
}
