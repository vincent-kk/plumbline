// Makes the one file that npm installs: `pnpm run bundle`, or `pnpm --filter @plumbline/cli run bundle` for this package alone.
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as esbuild from 'esbuild';
import { bundleOptions } from './scripts/build/bundleOptions.mjs';
import { faultsOf } from './scripts/build/faultsOf.mjs';

const ROOT = import.meta.dirname;
const OUTPUT = path.join(ROOT, 'dist/cli.js');

const manifest = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'),
);
const { metafile } = await esbuild.build({
  ...bundleOptions(manifest),
  absWorkingDir: ROOT,
  entryPoints: ['src/index.ts'],
  outfile: OUTPUT,
});
const faults = faultsOf(metafile, manifest);
if (faults.length > 0) {
  fs.rmSync(OUTPUT);
  faults.forEach((fault) => console.error(fault));
  process.exit(1);
}
fs.chmodSync(OUTPUT, 0o755);
