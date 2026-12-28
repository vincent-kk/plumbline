// filid:contract AC-extension-package
import * as fs from 'node:fs';
import * as path from 'node:path';
import { listFiles, PackageManager } from '@vscode/vsce';
import { describe, expect, it } from 'vitest';

const ROOT = path.join(__dirname, '../../..');
/** The files are looked for in the whole folder, `out` and the downloaded VS Code too, which takes seconds on a busy machine. */
const LISTING_MS = 60_000;
const read = (file: string) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));

describe('what is released', () => {
  it('can never go to npm, and has its version from the changesets all the same', () => {
    const { private: isPrivate, scripts } = read('package.json');
    expect(isPrivate).toBe(true);
    expect(Object.values(scripts).join('\n')).not.toMatch(
      /changeset (?:publish|pack)|npm publish/,
    );
    expect(read('.changeset/config.json').privatePackages.version).toBe(true);
  });

  it(
    'has the licences of all that is in it, and nothing of how it is made',
    async () => {
      const packed = await listFiles({
        cwd: ROOT,
        packageManager: PackageManager.None,
      });
      expect(packed).toEqual(expect.arrayContaining(['LICENSE', 'NOTICE.md']));
      const folders = new Set(
        packed
          .filter((file) => file.includes('/'))
          .map((file) => file.split('/')[0]),
      );
      expect([...folders].filter((one) => one !== 'dist')).toEqual(['assets']);
      // The pictures of the README are read from the repository.
      expect(packed.filter((file) => file.startsWith('assets/page/'))).toEqual(
        [],
      );
    },
    LISTING_MS,
  );
});
