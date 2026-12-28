// filid:contract AC-shard-store-link-failure
import * as fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createShard } from '../lib/files/createShard';
import { createDiskCacheStore } from '../lib/store/createDiskCacheStore';
import { manualTimers } from './helpers/manualTimers';
import { storeFolder } from './helpers/storeFolder';

const links = vi.hoisted(() => ({ fail: false }));
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return {
    ...actual,
    linkSync: (existing: fs.PathLike, created: fs.PathLike) => {
      if (links.fail) {
        throw Object.assign(new Error('operation not supported'), {
          code: 'ENOTSUP',
        });
      }
      actual.linkSync(existing, created);
    },
  };
});

const LIMITS = { maxBytes: 512 * 1024 * 1024, maxIdleMs: 90 * 86_400_000 };
const bytes = (text: string) => Uint8Array.from(Buffer.from(text));
const text = (value: Uint8Array | undefined) =>
  value === undefined ? undefined : Buffer.from(value).toString();

describe('a folder without hard links', () => {
  let folder: ReturnType<typeof storeFolder>;
  afterEach(() => {
    links.fail = false;
    folder.dispose();
  });

  it('reports a failed link other than EEXIST with its code and creates no shard', () => {
    folder = storeFolder();
    links.fail = true;
    expect(createShard(folder.folder, 0, folder.tempName())).toEqual({
      linkError: 'ENOTSUP',
    });
    expect(fs.existsSync(folder.shardPath(0))).toBe(false);
  });

  it('keeps the session in memory, logs it once and leaves no temporary file', async () => {
    folder = storeFolder();
    links.fail = true;
    const lines: string[] = [];
    const timers = manualTimers();
    const store = createDiskCacheStore({
      folder: folder.folder,
      limits: () => LIMITS,
      defer: timers.defer,
      log: (line) => lines.push(line),
    });
    timers.run(0);
    await store.ready;
    await store.put('blame', bytes('a'), bytes('one'));
    await store.put('blame', bytes('b'), bytes('two'));
    timers.run(0);
    expect(text(await store.get('blame', bytes('a')))).toBe('one');
    expect(text(await store.get('blame', bytes('b')))).toBe('two');
    expect(fs.readdirSync(folder.folder)).toEqual([]);
    expect(lines.filter((line) => line.includes('memory'))).toEqual([
      'cache disk writes unavailable (ENOTSUP); using memory for this session',
    ]);
    store.close();
  });
});
