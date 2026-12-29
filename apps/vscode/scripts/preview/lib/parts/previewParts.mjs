import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import { chromium } from 'playwright';
import { ROOT, VSCODE_COMMIT, WEB_FOLDER } from '../paths.mjs';
import { browserParts } from './browserParts.mjs';
import { webBuildPart } from './webBuildPart.mjs';

const require = createRequire(import.meta.url);
const PLAYWRIGHT = fs.realpathSync(path.join(ROOT, 'node_modules/playwright'));

/** Installs the headless Chromium by the command of the installed Playwright. */
const installBrowser = () =>
  new Promise((resolve, reject) => {
    const command = [path.join(PLAYWRIGHT, 'cli.js'), 'install'];
    const child = spawn(
      process.execPath,
      [...command, '--only-shell', 'chromium'],
      { stdio: 'inherit' },
    );
    const stop = () => child.kill();
    process.once('exit', stop);
    child.once('error', reject);
    child.once('exit', (code) => {
      process.off('exit', stop);
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`playwright install ended with ${code}`));
      }
    });
  });

/** The function `test-web` itself downloads with, so that it finds the build afterwards. */
const downloadWebBuild = () =>
  require('@vscode/test-web/out/server/download.js').downloadAndUnzipVSCode(
    WEB_FOLDER,
    'stable',
    VSCODE_COMMIT,
  );

/** The build of VS Code for the Web that the preview shows. */
export const webBuild = () =>
  webBuildPart(WEB_FOLDER, VSCODE_COMMIT, downloadWebBuild);

/** The browser of `pnpm run vscode preview:check`; a person opens the preview in a browser of their own. */
export function headlessBrowser() {
  // Playwright names the place of the full Chromium; the others lie beside it.
  const [cache = ''] = chromium.executablePath().split(`${path.sep}chromium-`);
  return browserParts({
    cache,
    own: path.dirname(
      createRequire(path.join(PLAYWRIGHT, 'package.json')).resolve(
        'playwright-core/package.json',
      ),
    ),
    install: installBrowser,
  });
}
