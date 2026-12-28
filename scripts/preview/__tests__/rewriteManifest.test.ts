import * as esbuild from 'esbuild';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rewriteManifest } from '../lib/build/rewriteManifest.mjs';

describe('the manifest of a preview that is open', () => {
  let folder: string | undefined;
  let context: esbuild.BuildContext | undefined;
  afterEach(async () => {
    await context?.dispose();
    fs.rmSync(folder ?? '', { recursive: true, force: true });
  });

  it('is written before each build, also when only a source of it changes', async () => {
    // esbuild names files by their real path, and the folder for them may be a link.
    folder = fs.mkdtempSync(
      path.join(fs.realpathSync(os.tmpdir()), 'preview-manifest-'),
    );
    const entry = path.join(folder, 'entry.ts');
    const source = path.join(folder, 'source.json');
    fs.writeFileSync(entry, 'export const one: number = 1;');
    fs.writeFileSync(source, '"first"');
    const written: string[] = [];
    let ended = 0;
    context = await esbuild.context({
      entryPoints: [entry],
      write: false,
      logLevel: 'silent',
      plugins: [
        rewriteManifest(entry, [source], () =>
          written.push(fs.readFileSync(source, 'utf8')),
        ),
        {
          name: 'count-ends',
          setup: ({ onEnd }) => onEnd(() => void (ended += 1)),
        },
      ],
    });
    await context.rebuild();
    expect(written).toEqual(['"first"']);
    await context.watch();
    // esbuild remembers how the files are when a build ends, so a change before that is lost.
    await vi.waitFor(() => expect(ended).toBe(2), 10_000);
    fs.writeFileSync(source, '"second"');
    await vi.waitFor(() => expect(written.at(-1)).toBe('"second"'), 10_000);
  }, 30_000);
});
