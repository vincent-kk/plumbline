// filid:contract AC-cli-bundle
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as esbuild from 'esbuild';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isolatedEnvironment } from '@plumbline/tools/src/__tests__/helpers/isolatedEnvironment';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { bundleOptions } from '../../scripts/build/bundleOptions.mjs';
import { faultsOf } from '../../scripts/build/faultsOf.mjs';

const ROOT = path.resolve(__dirname, '../..');
const MANIFEST = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'),
);
/** The thread that judges comments brings the compiler of TypeScript. The program has no features, so it is named by its path. */
const WITH_A_PACKAGE =
  '../../packages/features/src/pull-request/diff/lib/comments/compiler/thread.ts';

describe('the program that npm installs', () => {
  let folder: string;
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-cli-'));
  });
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));
  const bundle = async (entry: string, dependencies = {}) => {
    const manifest = { ...MANIFEST, dependencies };
    const outfile = path.join(folder, 'cli.js');
    const { metafile } = await esbuild.build({
      ...{ ...bundleOptions(manifest), absWorkingDir: ROOT, outfile },
      ...{ entryPoints: [entry], metafile: true },
    });
    return { outfile, faults: faultsOf(metafile, manifest) };
  };

  it('needs nothing that is not installed with it, and answers as a process of its own', async () => {
    const { faults, outfile } = await bundle(
      'src/index.ts',
      MANIFEST.dependencies,
    );
    expect(faults).toEqual([]);
    const repository = TestRepository.create();
    try {
      repository.write('a.txt', 'a\n');
      repository.commit('Work (#12)');
      const { status, stderr, stdout } = spawnSync(
        process.execPath,
        [outfile, 'trace', 'a.txt', '--offline'],
        {
          ...{ cwd: repository.root, encoding: 'utf8' },
          env: isolatedEnvironment({
            ...{ HOME: folder, USERPROFILE: folder, XDG_CACHE_HOME: folder },
            LOCALAPPDATA: folder,
          }),
        },
      );
      expect([status, stderr]).toEqual([0, '']);
      expect(stdout).toMatch(/^a\.txt:1\n/);
      expect(stdout).toMatch(/Work \(#12\) {2}\[1\]\n$/);
    } finally {
      repository.dispose();
    }
  });

  it.each([
    [['--help'], 0],
    [['unknown'], 2],
  ])(
    'ends as always when nobody reads what it says: %j',
    async (words, wanted) => {
      const { outfile } = await bundle('src/index.ts', MANIFEST.dependencies);
      const child = spawn(process.execPath, [outfile, ...words]);
      child.stdout.destroy();
      child.stderr.destroy();
      const [code] = await once(child, 'exit');
      expect(code).toBe(wanted);
    },
  );

  it('is not made while a package of somebody else is hidden in it, missing, or there for nothing', async () => {
    expect((await bundle(WITH_A_PACKAGE)).faults).toContainEqual(
      expect.stringContaining('typescript is in the bundle.'),
    );
    const declared = await bundle(WITH_A_PACKAGE, { typescript: '5.9.3' });
    expect(declared.faults).toEqual([]);
    expect(fs.statSync(declared.outfile).size).toBeLessThan(1_000_000);
    expect(
      (await bundle('src/index.ts', { typescript: '5.9.3' })).faults,
    ).toEqual(['typescript is in "dependencies", but nothing imports it.']);
    const imported = { external: true, path: '@a/b/c' };
    expect(
      faultsOf(
        { inputs: {}, outputs: { x: { imports: [imported] } } },
        { dependencies: {} },
      ),
    ).toEqual(['@a/b is imported, but is not in "dependencies".']);
  });
});
