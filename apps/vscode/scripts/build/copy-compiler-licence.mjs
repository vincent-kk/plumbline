// Called by esbuild.mjs: the licence of the compiler asks that a copy of it goes wherever the compiler goes.
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';

const ROOT = path.join(import.meta.dirname, '../..');
/** The features bring the compiler that is in `dist/comments.js`, so its texts are those of the package that they have. */
const { resolve } = createRequire(
  path.join(ROOT, '../../packages/features/package.json'),
);
/** NOTICE.md tells whose it is. */
const PACKAGE = path.dirname(resolve('typescript/package.json'));
const TEXTS = ['LICENSE.txt', 'ThirdPartyNoticeText.txt'];

/** Copies the licence beside the compiler. The build stops when the package has none. */
export function copyCompilerLicence(folder) {
  const target = path.join(ROOT, folder, 'typescript');
  fs.mkdirSync(target, { recursive: true });
  for (const name of TEXTS) {
    fs.copyFileSync(path.join(PACKAGE, name), path.join(target, name));
  }
}
