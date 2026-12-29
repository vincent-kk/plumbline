import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

export { VSCODE_COMMIT } from '../../vscodeBuild.mjs';

/** The root of the repository; every other place of the preview is under it. */
export const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);
/** The folder `test-web` may empty: it holds the build of VS Code for the Web and nothing else. */
export const WEB_FOLDER = path.join(ROOT, '.vscode-test/web');
/** Only this machine can open the page. */
export const HOST = '127.0.0.1';
/** The port of `preview`, so that its address stays the same; `docs/development.md` names it. */
export const PREVIEW_PORT = 47513;
/** What the preview builds; it is made anew by every run. */
export const OUT = path.join(ROOT, 'out/preview');
/** The graph of a real repository, once `scripts/measure/graph/collectGraph.ts` has read one. */
export const REAL_GRAPH = path.join(ROOT, 'out/real-graph/graph.json');
/** The extension and the folder of one use of the preview. */
const placesOf = (name) => ({
  extension: path.join(OUT, name, 'extension'),
  workspace: path.join(OUT, name, 'workspace'),
});
/** Each use has places of its own, so that a check does not replace what an open page shows. */
export const SERVED = placesOf('served');
export const CHECKED = placesOf('checked');
export const PICTURED = placesOf('pictured');
