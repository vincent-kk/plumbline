/* global MessageEvent, window -- what is given to `evaluate` runs in the page */
import { setTimeout as pause } from 'node:timers/promises';

/** Has the page of `Commit Details` get its piece once more, as when an answer about the commit came. */
export const showAgain = (frame) =>
  frame.evaluate(() => {
    const { innerHTML: html } = document.querySelector('main');
    window.dispatchEvent(
      new MessageEvent('message', { data: { kind: 'show', key: '', html } }),
    );
  });

/**
 * Presses an element and lets go of it only after something has come, as an answer does at any time.
 *
 * @param come - Has it come.
 * @param bySpace - Whether the space bar presses, and not the mouse.
 * @returns Whether the page heard the press.
 */
export async function pressWhile(frame, target, come, bySpace = false) {
  const { keyboard, mouse } = frame.page();
  await target.evaluate((one) =>
    window.addEventListener(
      'click',
      () => (document.documentElement.dataset.pressed = one.className),
      { capture: true, once: true },
    ),
  );
  if (bySpace) {
    await target.focus();
    await keyboard.down(' ');
  } else {
    await target.hover();
    await mouse.down();
  }
  await come();
  await (bySpace ? keyboard.up(' ') : mouse.up());
  await pause(100);
  return frame.evaluate(() => {
    const { dataset } = document.documentElement;
    const isHeard = dataset.pressed !== undefined;
    delete dataset.pressed;
    return isHeard;
  });
}
