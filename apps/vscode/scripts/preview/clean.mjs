// `pnpm run vscode preview:clean`: deletes what `pnpm run vscode preview:setup` downloaded and what the preview built.
// It says each folder before it deletes it, and keeps a browser another project uses.
import * as fs from 'node:fs';
import { cleanParts } from './lib/parts/cleanParts.mjs';
import { headlessBrowser, webBuild } from './lib/parts/previewParts.mjs';
import { OUT } from './lib/paths.mjs';

cleanParts([webBuild(), ...headlessBrowser()], console.log);
if (fs.existsSync(OUT)) {
  console.log(`Deleting what the preview built: ${OUT}`);
  fs.rmSync(OUT, { recursive: true, force: true });
}
console.log('PREVIEW_CLEAN_OK');
