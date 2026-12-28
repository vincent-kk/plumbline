// Called by esbuild.js: the licence of the compiler asks that a copy of it goes wherever the compiler goes.
import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = path.join(import.meta.dirname, '../..');
/** The texts of the package in `dist/comments.js`; NOTICE.md tells whose it is. */
const PACKAGE = path.join(ROOT, 'node_modules/typescript');
const TEXTS = ['LICENSE.txt', 'ThirdPartyNoticeText.txt'];

/** Copies the licence beside the compiler. The build stops when the package has none. */
export function copyCompilerLicence(folder) {
  const target = path.join(ROOT, folder, 'typescript');
  fs.mkdirSync(target, { recursive: true });
  for (const name of TEXTS) {
    fs.copyFileSync(path.join(PACKAGE, name), path.join(target, name));
  }
}
