// filid:contract AC-platform-paths
import { describe, expect, it } from 'vitest';
import { isWithin } from '../lib/paths/isWithin';
import { pathKey } from '../lib/paths/pathKey';
import { samePath } from '../lib/paths/samePath';

describe('paths from git and from Node', () => {
  it.each([
    ['C:/Work/a', 'c:\\work\\A', true],
    ['C:/work/a/', 'c:\\work\\a', true],
    ['C:/', 'c:\\', true],
    ['//server/share/a', '\\\\server\\share\\a', true],
    ['C:/work/a', 'D:/work/a', false],
    ['C:/work/a', 'C:/work/ab', false],
  ])('on Windows %s and %s: %s', (one, other, isSame) => {
    expect(samePath(one, other, 'windows')).toBe(isSame);
  });

  it('stay as they are on macOS and Linux, where letters and a backslash count', () => {
    expect(pathKey('/Work/a\\b', 'macos')).toBe('/Work/a\\b');
    expect(samePath('/work/a', '/work/A', 'linux')).toBe(false);
  });

  it.each([
    ['C:/work/a', 'c:\\work\\a\\b.txt', 'windows', true],
    ['C:/work/a', 'c:\\work\\a', 'windows', true],
    ['C:/work/a', 'c:\\work\\ab', 'windows', false],
    ['C:/', 'c:\\work', 'windows', true],
    ['/work/a', '/work/a/b.txt', 'linux', true],
    ['/work/a', '/work/a', 'macos', true],
    ['/work/a', '/work/ab', 'macos', false],
    ['/', '/work', 'linux', true],
  ] as const)('%s holds %s on %s: %s', (root, path, kind, isInside) => {
    expect(isWithin(root, path, kind)).toBe(isInside);
  });
});
