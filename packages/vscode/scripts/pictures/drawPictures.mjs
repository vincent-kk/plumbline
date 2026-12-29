// `pnpm run vscode draw:pictures [--only <name>]`: draws the pictures of the page in the marketplace anew, from the scenes of
// `scripts/preview` in a browser without a window, one after the other. It needs what `preview:setup` downloads. No request
// leaves this machine, and it ends by itself.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseArgs } from 'node:util';
import { buildPreview } from '../preview/lib/build/buildPreview.mjs';
import { createStops } from '../preview/lib/createStops.mjs';
import {
  headlessBrowser,
  webBuild,
} from '../preview/lib/parts/previewParts.mjs';
import { PICTURED, ROOT } from '../preview/lib/paths.mjs';
import { startServer } from '../preview/lib/startServer.mjs';
import { drawPicture } from './lib/drawPicture.mjs';
import { DRAWN } from './lib/pictures.mjs';

const THEME = 'Dark 2026';

const { only } = parseArgs({ options: { only: { type: 'string' } } }).values;
const wanted = Object.entries(DRAWN).filter(
  ([name]) => only === undefined || name === only,
);
if (wanted.length === 0) {
  console.error(
    `No picture is called "${only}". There are: ${Object.keys(DRAWN).join(', ')}`,
  );
  process.exit(1);
}
if (![webBuild(), ...headlessBrowser()].every(({ isThere }) => isThere())) {
  console.error(
    'Something is missing. Run `pnpm run vscode preview:setup`, then this.',
  );
  process.exit(1);
}

const { add: stopLater, stopAll } = createStops();
try {
  await buildPreview(PICTURED, { theme: THEME });
  const server = await startServer(PICTURED);
  stopLater(server.stop);
  for (const [name, picture] of wanted) {
    const file = await drawPicture(server.address, name, picture, stopLater);
    const size = Math.ceil(fs.statSync(file).size / 1024);
    console.log(`${path.relative(ROOT, file)}: ${size} KB`);
  }
  console.log('DRAW_PICTURES_OK');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await stopAll();
}
