// filid:contract AC-vscode-scripts-package
import * as fs from 'node:fs';
import * as path from 'node:path';
import { listFiles, PackageManager } from '@vscode/vsce';
import { buildSync } from 'esbuild';
import { version } from 'typescript';
import { describe, expect, it } from 'vitest';
import { copyPackageTexts } from '../copy-package-texts.mjs';

const ROOT = path.join(__dirname, '../../..');
/** The changes of all packages wait in one place, at the top of the repository. */
const CHANGES = '../../.changeset/config.json';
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
    expect(read(CHANGES).privatePackages.version).toBe(true);
  });

  it(
    'has the licences of all that is in it, and nothing of how it is made',
    async () => {
      // The build makes these, and the tests run without one as well.
      copyPackageTexts();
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

  it('has the compiler in a file of its own, which NOTICE.md tells', () => {
    const inputsOf = (entry: string) =>
      Object.keys(
        buildSync({
          ...{ entryPoints: [entry], bundle: true, platform: 'node' },
          ...{ external: ['vscode'], write: false, metafile: true },
          outdir: path.join(ROOT, 'out'),
        }).metafile.inputs,
      ).filter((name) => name.includes('node_modules/typescript/'));
    expect(inputsOf('src/extension/index.ts')).toEqual([]);
    const thread =
      '@plumbline/core/src/features/pull-request/diff/lib/comments/compiler/thread';
    expect(inputsOf(thread)).toHaveLength(1);
    const notice = fs.readFileSync(path.join(ROOT, 'NOTICE.md'), 'utf8');
    expect(notice).toContain(
      `Version: ${version}, from the package \`typescript\``,
    );
  });
});
