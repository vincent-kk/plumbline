// filid:contract AC-shard-store-short-process
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bundleWorker } from '#tools/__tests__/helpers/forkBundledWorker';
import { storeFolder } from './helpers/storeFolder';

describe('a program that ends soon', () => {
  let folder: ReturnType<typeof storeFolder>;
  let program: Awaited<ReturnType<typeof bundleWorker>>;
  beforeEach(async () => {
    folder = storeFolder();
    program = await bundleWorker(
      path.join(__dirname, 'helpers', 'shortProgram.ts'),
    );
  });
  afterEach(() => {
    program.dispose();
    folder.dispose();
  });

  it('lives until the store is ready, and no longer for its maintenance', async () => {
    const report = path.join(folder.folder, 'report');
    await program.fork([folder.folder, report]).exited;
    expect(fs.existsSync(report)).toBe(true);
  });
});
