// filid:contract AC-shard-store-folder
import { describe, expect, it } from 'vitest';
import { resolveCacheFolder } from '../lib/folder/resolveCacheFolder';

const HOME = '/home/someone';

describe('the cache folder', () => {
  it('is under Library/Caches on macOS', () => {
    expect(
      resolveCacheFolder({
        kind: 'macos',
        env: {},
        home: '/Users/someone',
      }),
    ).toBe('/Users/someone/Library/Caches/plumbline/shards');
  });

  it('is under ~/.cache on Linux without XDG_CACHE_HOME', () => {
    expect(resolveCacheFolder({ kind: 'linux', env: {}, home: HOME })).toBe(
      '/home/someone/.cache/plumbline/shards',
    );
  });

  it('follows an absolute XDG_CACHE_HOME on Linux', () => {
    expect(
      resolveCacheFolder({
        kind: 'linux',
        env: { XDG_CACHE_HOME: '/var/cache/someone' },
        home: HOME,
      }),
    ).toBe('/var/cache/someone/plumbline/shards');
  });

  it('ignores an empty or relative XDG_CACHE_HOME', () => {
    for (const value of ['', 'cache', './cache']) {
      expect(
        resolveCacheFolder({
          kind: 'linux',
          env: { XDG_CACHE_HOME: value },
          home: HOME,
        }),
        value,
      ).toBe('/home/someone/.cache/plumbline/shards');
    }
  });

  it('gives no folder without a home', () => {
    expect(
      resolveCacheFolder({ kind: 'macos', env: {}, home: '' }),
    ).toBeUndefined();
    expect(
      resolveCacheFolder({
        kind: 'linux',
        env: { XDG_CACHE_HOME: '/x' },
        home: '',
      }),
    ).toBeUndefined();
  });

  it('is under LocalAppData on Windows, in whatever letters that is named', () => {
    const home = 'C:\\Users\\someone';
    const env = { LocalAppData: 'D:\\Local' };
    expect(resolveCacheFolder({ kind: 'windows', env, home })).toBe(
      'D:\\Local\\plumbline\\shards',
    );
    expect(resolveCacheFolder({ kind: 'windows', env: {}, home })).toBe(
      'C:\\Users\\someone\\AppData\\Local\\plumbline\\shards',
    );
  });
});
