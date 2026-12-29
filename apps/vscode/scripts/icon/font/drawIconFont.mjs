// `pnpm run vscode draw:icon-font`: makes plumbline-icons.ttf, the font of the extension's own icons, from the drawings beside this
// file. The manifest names the icons; the drawing of one has its name.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { FONT, readIcons } from './lib/iconFiles.mjs';
import { makeIconFont } from './lib/makeIconFont.mjs';

fs.writeFileSync(FONT, makeIconFont(path.basename(FONT, '.ttf'), readIcons()));
