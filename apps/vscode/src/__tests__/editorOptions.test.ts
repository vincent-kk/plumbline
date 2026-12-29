import * as fs from 'node:fs';
import * as path from 'node:path';
import { expect, it } from 'vitest';

const SOURCE = path.resolve(__dirname, '..');
/** Gives an editor another option, whole or one of them. A webview and the comments have options too, which are their own. */
const CHANGES_OPTIONS = /(?<!webview|controller)\.options(?:\.\w+)?\s*=(?!=)/;

it('are changed by no code of the product, since VS Code keeps them for the next tab of the editor', () => {
  const files = fs
    .readdirSync(SOURCE, { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.ts$/.test(name) && !name.includes('__tests__'));
  expect(files.length).toBeGreaterThan(300);
  const changing = files.filter((name) =>
    CHANGES_OPTIONS.test(fs.readFileSync(path.join(SOURCE, name), 'utf8')),
  );
  expect(changing).toEqual([]);
  // The pattern finds what it is for.
  expect(CHANGES_OPTIONS.test('editor.options = { lineNumbers: 0 }')).toBe(
    true,
  );
});
