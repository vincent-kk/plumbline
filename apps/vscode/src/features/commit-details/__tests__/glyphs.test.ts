// filid:contract AC-commit-details-icons
import * as fs from 'node:fs';
import { COMMIT_ACTS } from '#vscode/tools/commit-facts/constants/commitActs';
import { COMMIT_TEXT } from '#vscode/tools/commit-facts/constants/commitText';
import { PRESENTATION } from '#vscode/features/blame/constants/presentation';
import { PULL_TEXT } from '#vscode/tools/pull-words/constants/pullText';
import { SIDE_BAR } from '../constants/presentation';
import { describe, expect, it } from 'vitest';
import { GLYPHS } from '../constants/glyphs';

const FONT = 'node_modules/@vscode/codicons';
const named = new Map(
  fs
    .readFileSync(`${FONT}/dist/codicon.csv`, 'utf8')
    .split(/\r?\n/)
    .map((row) => row.split(','))
    .map(([name = '', , code = '']) => [name, code.toLowerCase()]),
);
for (const [name, own] of Object.entries<{
  default: { fontCharacter: string };
}>(JSON.parse(fs.readFileSync('package.json', 'utf8')).contributes.icons)) {
  named.set(name, own.default.fontCharacter.slice(1).toLowerCase());
}
/** Every icon that the texts of a commit, a pull request or a status name. */
const used = [
  ...JSON.stringify([
    PULL_TEXT,
    PRESENTATION.status,
    COMMIT_ACTS.actions,
    SIDE_BAR,
  ]).matchAll(/"(?:cutIcon|icon)":"([\w-]+)/g),
].map(([, name = '']) => name);

describe('the icons of the page', () => {
  it('have the characters of the font that is shipped', () => {
    for (const [name, glyph] of Object.entries(GLYPHS)) {
      expect(glyph, name).toBe(named.get(name));
    }
    const { dateIcon } = COMMIT_TEXT;
    for (const name of [...used, dateIcon, COMMIT_TEXT.notCommittedIcon]) {
      expect(GLYPHS, name).toHaveProperty([name]);
    }
  });

  it('are named in the notice with their version', () => {
    const { version } = JSON.parse(
      fs.readFileSync(`${FONT}/package.json`, 'utf8'),
    );
    const notice = fs.readFileSync('NOTICE.md', 'utf8');
    expect(notice).toContain(`Version: ${version},`);
    expect(notice).toContain('CC BY 4.0');
  });
});
