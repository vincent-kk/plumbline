import { findDrawnFrame } from './findDrawnFrame.mjs';

/** More places than a page of `Commit Details` has, so that a trap ends too. */
const MOST = 40;

/** Runs in the page: the name of what has the focus, or nothing outside of `main`. */
const focused = () => {
  const at = document.activeElement;
  if (!at?.closest('main') || !at.matches('a, button')) {
    return undefined;
  }
  // The characters of an icon font are for private use.
  const text = at.getAttribute('aria-label') ?? at.innerText;
  return text.replace(/\p{Co}/gu, '').trim();
};

/** Presses Tab through the drawn view and gives the names of what it reaches, one in a line. */
export async function readTabs(page) {
  const frame = await findDrawnFrame(page);
  if (frame === undefined) {
    return '';
  }
  await frame.locator('main').focus();
  const names = [];
  for (let step = 0; step < MOST; step++) {
    await page.keyboard.press('Tab');
    const name = await frame.evaluate(focused);
    if (name === undefined) {
      break;
    }
    names.push(name);
  }
  return names.join('\n');
}
