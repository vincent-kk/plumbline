import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { ICON_FONTS } from '#vscode/tools/page-kit';
import { copyIconFont } from '../copy-icon-font.mjs';

const { icons } = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../../../package.json'), 'utf8'),
).contributes;

let root: string;
beforeEach(() => (root = fs.mkdtempSync(path.join(os.tmpdir(), 'icons-'))));
afterEach(() => fs.rmSync(root, { recursive: true }));

it('puts the fonts of the icons where the pages and VS Code look for them, and nothing else', () => {
  const folder = path.join(root, 'dist/webview');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'old.js'), '');
  copyIconFont(path.join(root, 'dist'));
  expect(fs.readdirSync(folder).toSorted()).toEqual(
    Object.values(ICON_FONTS).toSorted(),
  );
  const contributed = Object.entries<{ default: { fontPath: string } }>(icons);
  expect(contributed.length).toBeGreaterThan(0);
  for (const [name, icon] of contributed) {
    expect(path.join(root, icon.default.fontPath)).toBe(
      path.join(folder, ICON_FONTS.own),
    );
    // A hover of VS Code draws no icon with other letters in its name.
    expect(name).toMatch(/^plumbline(?:-[a-z]+)+$/);
  }
});
