import * as esbuild from 'esbuild';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { OUT, REAL_GRAPH, ROOT } from '../paths.mjs';

/** Reads the scenes of the preview, which are TypeScript, for a script of Node. */
export async function loadScenes() {
  const outfile = path.join(OUT, 'scenes.cjs');
  await esbuild.build({
    entryPoints: [path.join(ROOT, 'scripts/preview/app/scenes/allScenes.ts')],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    logLevel: 'warning',
    define: { HAS_REAL_GRAPH: String(fs.existsSync(REAL_GRAPH)) },
  });
  return createRequire(import.meta.url)(outfile).SCENES;
}
