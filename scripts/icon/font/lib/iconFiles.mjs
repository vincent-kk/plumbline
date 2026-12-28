import * as fs from 'node:fs';
import * as path from 'node:path';

const FOLDER = path.join(import.meta.dirname, '..');
const MANIFEST = path.join(FOLDER, '../../../package.json');

/** The font that is made from the drawings beside it. */
export const FONT = path.join(FOLDER, 'plumbline-icons.ttf');

/**
 * Reads what the font is made from: the icons that the manifest contributes, each with the drawing that has its name.
 * @throws When one has no drawing.
 */
export const readIcons = () =>
  Object.entries(
    JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).contributes.icons,
  ).map(([name, icon]) => ({
    character: Number.parseInt(icon.default.fontCharacter.slice(1), 16),
    drawing: fs.readFileSync(path.join(FOLDER, `${name}.svg`), 'utf8'),
  }));
