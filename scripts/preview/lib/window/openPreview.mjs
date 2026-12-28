import { hearOpened } from '../check/openedAddresses.mjs';
import { until } from '../until.mjs';

/** What Chromium is started with, so that no request leaves this machine. */
export const OFFLINE =
  '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE *.localhost , EXCLUDE 127.0.0.1';

/**
 * Opens the preview in a window of its own, which shares nothing with others, drawn at twice the size.
 * @param viewport - The size of the page; `null` for that of the browser's window, at the scale it was started with.
 * @param problems - Gets what the preview's extension says of its failures.
 * @returns The page, and the titles of the scenes that were shown, to which each new one is added.
 * @throws When no scene is shown within a minute.
 */
export async function openPreview(browser, address, viewport, problems = []) {
  const context = await browser.newContext({
    viewport,
    ...(viewport !== null && { deviceScaleFactor: 2 }),
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const shown = [];
  // VS Code adds its own styling after a message, so the title ends at a word of ours.
  const hear = (message) => {
    const said = message.text();
    const [, title] = /PREVIEW_SCENE (.*?) SHOWN/.exec(said) ?? [];
    if (title !== undefined) {
      shown.push(title);
    } else if (/plumbline-preview.*(?:fail|error)/i.test(said)) {
      problems.push(said);
    }
  };
  context.on('console', hear);
  page.on('worker', (worker) => worker.on('console', hear));
  hearOpened(page);
  await page.goto(address);
  if (!(await until(async () => shown.length > 0, Boolean, 60_000))) {
    throw new Error(`the preview did not start\n${problems.join('\n')}`);
  }
  return { page, shown };
}
