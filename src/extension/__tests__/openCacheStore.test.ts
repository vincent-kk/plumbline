// filid:contract AC-extension-cache
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openCacheStore } from '../lib/cache/openCacheStore';

const LIMITS = () => ({ maxBytes: 1 << 30, maxIdleMs: 86_400_000 });
const bytes = (text: string) => Uint8Array.from(Buffer.from(text));

describe('openCacheStore', () => {
  let work: string;
  const disposers: Array<() => void> = [];
  afterEach(() => {
    disposers.splice(0).forEach((dispose) => dispose());
    fs.rmSync(work, { recursive: true, force: true });
  });
  const opened = (folder: string | undefined) => {
    const lines: string[] = [];
    const store = openCacheStore({
      folder,
      limits: LIMITS,
      log: (line) => lines.push(line),
    });
    disposers.push(() => store.dispose());
    return { store, lines };
  };

  it('makes no file before it is opened', async () => {
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-open-'));
    const folder = path.join(work, 'shards');
    const { store } = opened(folder);
    expect(await store.get('blame', bytes('k'))).toBeUndefined();
    expect(fs.existsSync(folder)).toBe(false);
    store.open();
    await store.ready;
    expect(fs.existsSync(folder)).toBe(true);
  });

  it('keeps entries in memory when the host has no cache folder, and says so once', async () => {
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-open-'));
    const { store, lines } = opened(undefined);
    store.open();
    store.open();
    await store.ready;
    await store.put('blame', bytes('k'), bytes('v'));
    expect(
      Buffer.from((await store.get('blame', bytes('k')))!).toString(),
    ).toBe('v');
    expect(lines).toHaveLength(1);
  });

  it('keeps entries in memory when the folder cannot be made', async () => {
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-open-'));
    fs.writeFileSync(path.join(work, 'file'), 'x');
    const { store, lines } = opened(path.join(work, 'file', 'shards'));
    store.open();
    await store.ready;
    await store.put('blame', bytes('k'), bytes('v'));
    expect(
      Buffer.from((await store.get('blame', bytes('k')))!).toString(),
    ).toBe('v');
    expect(lines).toEqual([expect.stringContaining('memory')]);
  });

  it('shares entries between two stores over one folder', async () => {
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-open-'));
    const folder = path.join(work, 'shards');
    const first = opened(folder).store;
    first.open();
    await first.ready;
    await first.put('blame', bytes('k'), bytes('shared'));
    const second = opened(folder).store;
    second.open();
    await second.ready;
    expect(
      Buffer.from((await second.get('blame', bytes('k')))!).toString(),
    ).toBe('shared');
  });
});
