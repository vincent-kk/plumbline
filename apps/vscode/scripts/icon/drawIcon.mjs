// `pnpm run vscode draw:icon`: draws assets/plumbline.png, the picture of the extension in the list of extensions, from
// plumbline.svg beside this file. It needs the browser of `pnpm run vscode preview:setup`.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { chromium } from 'playwright';

const DRAWING = path.join(import.meta.dirname, 'plumbline.svg');
const PICTURE = path.join(import.meta.dirname, '../../assets/plumbline.png');
/** The width and the height in pixels. */
const SIZE = 256;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: SIZE, height: SIZE },
  });
  await page.setContent(
    `<style>body { margin: 0; } svg { display: block; }</style>${fs.readFileSync(DRAWING, 'utf8')}`,
  );
  // Without the ground of the page, the corners outside of the drawing stay transparent.
  await page.screenshot({ path: PICTURE, omitBackground: true });
} finally {
  await browser.close();
}
