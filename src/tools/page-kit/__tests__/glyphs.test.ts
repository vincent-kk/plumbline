// filid:contract AC-page-kit-icons
import * as fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GLYPHS } from '../constants/glyphs';
import { OWN_ICONS_STYLE } from '../constants/ownIconsStyle';

const FONT = 'node_modules/@vscode/codicons/dist/codicon.csv';

describe('the icons of the pages', () => {
  it('have the characters of the font that is shipped', () => {
    const codes = new Map(
      fs
        .readFileSync(FONT, 'utf8')
        .split(/\r?\n/)
        .map((row) => row.split(','))
        .map(([name = '', , code = '']) => [name, code.toLowerCase()]),
    );
    const { icons } = JSON.parse(
      fs.readFileSync('package.json', 'utf8'),
    ).contributes;
    for (const [name, own] of Object.entries<{
      default: { fontCharacter: string };
    }>(icons)) {
      codes.set(name, own.default.fontCharacter.slice(1).toLowerCase());
    }
    for (const [name, glyph] of Object.entries(GLYPHS)) {
      expect(glyph.toString(16), name).toBe(codes.get(name));
    }
  });

  it('are asked from the own font only where it has them', () => {
    const [, from = '', to = ''] =
      /^unicode-range: U\+(\w+)-(\w+);$/.exec(OWN_ICONS_STYLE) ?? [];
    for (const [name, glyph] of Object.entries(GLYPHS)) {
      const isInRange =
        glyph >= Number.parseInt(from, 16) && glyph <= Number.parseInt(to, 16);
      expect(isInRange, name).toBe(name.startsWith('plumbline-'));
    }
  });
});
