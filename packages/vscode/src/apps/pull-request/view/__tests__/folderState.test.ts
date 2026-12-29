// filid:contract AC-pr-view-folders
import { fileTree } from '#vscode/tools/page-kit';
import { describe, expect, it } from 'vitest';
import { listFolders } from '../lib/model/files/listFolders';
import { listRows } from '../lib/model/files/listRows';
import { pathsBelow } from '../lib/model/files/pathsBelow';
import { chipName } from '../lib/words/chipName';
import type { Listed, ListedFolder } from '../types/listed';
import type { FileRow } from '../types/told';

const fileAt = (path: string, viewed: FileRow['viewed'] = 'unviewed') => ({
  ...{ path, kind: 'M' as const, viewed },
  ...{ threads: 0, hasText: true },
});
const isRead = ({ viewed }: FileRow) => viewed === 'viewed';
const listed = (files: readonly FileRow[], hidden: readonly FileRow[] = []) =>
  listFolders(fileTree(files), hidden, isRead);
const isFolder = (item: Listed | undefined): item is ListedFolder =>
  item !== undefined && 'children' in item;
/** A folder with a file of each state. */
const of = (...states: readonly FileRow['viewed'][]) => {
  const [folder] = listed(
    states.map((viewed, at) => fileAt(`a/${at}.ts`, viewed)),
  );
  if (!isFolder(folder)) {
    throw new Error('it is no folder');
  }
  return { ...folder, paths: pathsBelow(folder) };
};

describe('a folder', () => {
  it('has a box that says all, some or none, and a press makes it all', () => {
    expect(of('viewed', 'viewed')).toMatchObject({ box: 'on', read: 2 });
    expect(of('viewed', 'unviewed')).toMatchObject({ box: 'mixed', read: 1 });
    expect(of('unviewed', 'dismissed')).toMatchObject({ box: 'off', read: 0 });
    const marks = [of('viewed'), of('viewed', 'unviewed'), of('unviewed')];
    expect(marks.map(({ isViewed }) => isViewed)).toEqual([false, true, true]);
    expect(of('viewed', 'unviewed').paths).toEqual(['a/0.ts', 'a/1.ts']);
  });

  it('says that GitHub has told of none, and a press marks also those of which it has not', () => {
    const none = of('unknown', 'unknown');
    expect(none).toMatchObject({ box: 'unknown', read: 0, isViewed: true });
    expect(none.paths).toEqual(['a/0.ts', 'a/1.ts']);
    const some = of('viewed', 'unknown');
    expect(some).toMatchObject({ box: 'mixed', read: 1, isViewed: true });
    expect(some.paths).toEqual(['a/0.ts', 'a/1.ts']);
    expect(of('unviewed', 'unknown')).toMatchObject({ box: 'off' });
  });

  it('counts what is in sight however deep below it, and apart from that what is hidden', () => {
    const files = [
      fileAt('src/lib/deep/one.ts', 'viewed'),
      fileAt('src/lib/two.ts'),
      fileAt('src/main.ts', 'viewed'),
      fileAt('srcs/other.ts'),
    ];
    const hidden = [
      fileAt('src/lib/deep/one.test.ts', 'viewed'),
      fileAt('src/lib.md'),
      fileAt('gone/all.md'),
    ];
    const told = listRows(listed(files, hidden), new Set()).flatMap(
      ({ item }) =>
        isFolder(item)
          ? [[item.path, item.read, item.count, item.hidden, item.box]]
          : [],
    );
    expect(told).toEqual([
      ['src', 2, 3, 2, 'mixed'],
      ['src/lib', 1, 2, 1, 'mixed'],
      ['src/lib/deep', 1, 1, 1, 'on'],
      ['srcs', 0, 1, 0, 'off'],
    ]);
  });
});

describe('the rows of the files', () => {
  const items = listed([
    ...[fileAt('src/lib/a.ts'), fileAt('src/lib/b.ts'), fileAt('src/c.ts')],
    fileAt('d.ts'),
  ]);
  const rows = (...folded: readonly string[]) =>
    listRows(items, new Set(folded)).map(
      ({ among, isOpen, item, level, place }) =>
        [
          ...['children' in item ? item.path : item.file.path, level],
          ...[`${place} of ${among}`, isOpen],
        ] as const,
    );

  it('have a level, and a place among those of the same folder', () => {
    expect(rows()).toEqual([
      ['src', 1, '1 of 2', true],
      ['src/lib', 2, '1 of 2', true],
      ['src/lib/a.ts', 3, '1 of 2', undefined],
      ['src/lib/b.ts', 3, '2 of 2', undefined],
      ['src/c.ts', 2, '2 of 2', undefined],
      ['d.ts', 1, '2 of 2', undefined],
    ]);
  });

  it('are without those in a folded folder, which keeps its own', () => {
    expect(rows('src/lib')).toEqual([
      ['src', 1, '1 of 2', true],
      ['src/lib', 2, '1 of 2', false],
      ['src/c.ts', 2, '2 of 2', undefined],
      ['d.ts', 1, '2 of 2', undefined],
    ]);
    expect(rows('src', 'src/lib').map(([path]) => path)).toEqual([
      'src',
      'd.ts',
    ]);
  });
});

describe('the name of a filter behind the word "Hide"', () => {
  it('does not say it twice', () => {
    const names = ['Hide tests', 'hide  Docs', 'Generated', 'Hide', 'Hideous'];
    expect(names.map(chipName)).toEqual([
      ...['Tests', 'Docs', 'Generated', 'Hide', 'Hideous'],
    ]);
  });
});
