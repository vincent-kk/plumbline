import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = path.join(import.meta.dirname, '../..');
/** The font of VS Code's icons and that of our own; NOTICE.md tells whose they are. */
const FONTS = [
  'node_modules/@vscode/codicons/dist/codicon.ttf',
  'scripts/icon/font/plumbline-icons.ttf',
].map((file) => path.join(ROOT, file));

/**
 * Copies the fonts of the icons to where the pages and VS Code load them from, and empties that folder before.
 * @param dist - The folder of the bundle. Its `webview` holds only what a page loads, because a page may read
 *   that whole folder.
 * @throws When the package is not installed.
 */
export function copyIconFont(dist) {
  const folder = path.join(dist, 'webview');
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  for (const font of FONTS) {
    fs.copyFileSync(font, path.join(folder, path.basename(font)));
  }
}
