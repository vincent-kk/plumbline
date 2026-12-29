import * as fs from 'node:fs';
import * as path from 'node:path';
import { chromium } from 'playwright';
import { OUT, ROOT } from '../../preview/lib/paths.mjs';
import { chooseScene } from '../../preview/lib/window/chooseScene.mjs';
import { OFFLINE, openPreview } from '../../preview/lib/window/openPreview.mjs';
import { WAIT_MS } from './pictures.mjs';

/** Where the page of the marketplace has its pictures; `README.md` links to them and `.vscodeignore` leaves them out. */
const PICTURES = path.join(ROOT, '../../assets/page');
/** The width of every window, so that letters are as large in each picture on the page. */
const WIDTH = 1080;
/** Longer than anything takes that comes a moment later or fades in, such as a hover. */
const SETTLE_MS = 1500;

/**
 * Starts a browser whose window is drawn at twice the size, as on a screen of high density. The scale that Playwright
 * sets instead rounds the places of letters, so that icons stand out of line beside their words.
 */
const launch = (height) =>
  chromium.launch({
    args: [
      ...[OFFLINE, '--force-device-scale-factor=2'],
      `--window-size=${WIDTH},${height}`,
    ],
  });

/**
 * Draws one picture in a browser of its own and closes that again. The file is replaced only once the new one is whole.
 * @param picture - One of `DRAWN`.
 * @param stopLater - Is told how the browser is closed, for a run that ends before its time.
 * @returns The path of the file.
 */
export async function drawPicture(
  address,
  name,
  { height, press, scene },
  stopLater,
) {
  const browser = await launch(height);
  stopLater(() => browser.close());
  const drawn = path.join(OUT, `${name}.png`);
  try {
    const { page, shown } = await openPreview(browser, address, null);
    try {
      if (!(await chooseScene(page, shown, scene, WAIT_MS))) {
        throw new Error(`the scene "${scene}" was not shown`);
      }
      await press(page);
      await page.waitForTimeout(SETTLE_MS);
    } finally {
      // After a failure it shows what was in the window.
      await page.screenshot({ path: drawn });
    }
  } catch (error) {
    throw new Error(`"${name}" is not drawn, see ${drawn}\n${error.message}`);
  } finally {
    await browser.close();
  }
  fs.mkdirSync(PICTURES, { recursive: true });
  const target = path.join(PICTURES, `${name}.png`);
  fs.renameSync(drawn, target);
  return target;
}
