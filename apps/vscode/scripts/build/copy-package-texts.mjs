// Called by esbuild.mjs: the page of the product and its licence have one home, at the top of the repository, and a package has to bring
// both. The copies are ignored by git.
import * as fs from 'node:fs';
import * as path from 'node:path';

const PACKAGE = path.join(import.meta.dirname, '../..');
const REPOSITORY = path.join(PACKAGE, '../..');
const TEXTS = ['README.md', 'LICENSE'];

/** Copies them beside the manifest, where the program that makes the package looks for them. */
export function copyPackageTexts() {
  for (const name of TEXTS) {
    fs.copyFileSync(path.join(REPOSITORY, name), path.join(PACKAGE, name));
  }
}
