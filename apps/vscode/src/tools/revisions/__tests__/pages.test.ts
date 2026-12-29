// filid:contract AC-revisions-limit
import { describe, expect, it, vi } from 'vitest';
import { cutName } from '../lib/changes/cut/cutName';
import { isWhole } from '../lib/changes/cut/isWhole';
import { pageAround } from '../lib/changes/cut/pageAround';
import { pageTitle } from '../lib/changes/cut/pageTitle';
import { readCutName } from '../lib/changes/cut/readCutName';
import { turnPage } from '../lib/changes/cut/turnPage';
import { wholeTitle } from '../lib/changes/cut/wholeTitle';
import type { FilePage, PageWay } from '../types/filePage';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const many = (count: number) =>
  Array.from({ length: count }, (_, at) => ({ path: `f${at}` }));
const placesOf = ({ start, end }: FilePage<unknown>) => [start, end];

describe('the files that are opened when they are too many', () => {
  it.each([
    ['in the middle', 'f5', ['f3', 'f4', 'f5', 'f6']],
    ['near the start', 'f1', ['f0', 'f1', 'f2', 'f3']],
    ['at the end', 'f9', ['f6', 'f7', 'f8', 'f9']],
    ['nowhere', 'other', ['f0', 'f1', 'f2', 'f3']],
    ['not named', undefined, ['f0', 'f1', 'f2', 'f3']],
  ])('follow each other around a file %s', (_, path, expected) => {
    const files = many(10);
    const page = pageAround(files, path, 4);
    expect(page.files.map((one) => one.path)).toEqual(expected);
    expect(page.files).toEqual(files.slice(page.start, page.end));
    expect(isWhole(page)).toBe(false);
    const whole = pageAround(files, path, 10);
    expect([whole.files, isWhole(whole)]).toEqual([files, true]);
  });

  it('are a thousand, or all that there are', () => {
    expect(pageAround(many(1000), 'f999').files).toHaveLength(1000);
    const some = pageAround(many(6698), 'f3000');
    expect([...placesOf(some), some.total]).toEqual([2500, 3500, 6698]);
  });
});

describe('the files before and after those that are open', () => {
  const files = many(10);

  it.each<[PageWay, number, number[]]>([
    ['next', 0, [4, 8]],
    ['next', 4, [8, 10]],
    ['previous', 8, [4, 8]],
    ['previous', 4, [0, 4]],
    // The open ones begin between two pages.
    ['next', 3, [4, 8]],
    ['previous', 3, [0, 4]],
    ['next', 5, [8, 10]],
    ['previous', 6, [4, 8]],
    // Nothing is on that side, as after a filter hid more.
    ['next', 8, [8, 10]],
    ['previous', 0, [0, 4]],
    ['next', 40, [8, 10]],
    ['previous', 40, [8, 10]],
  ])('are at the %s place of a page from %i', (way, start, places) => {
    expect(placesOf(turnPage(files, start, way, 4))).toEqual(places);
  });

  it.each([1, 9, 10, 11, 12, 13])(
    'leave none of %i out from any start, and come again on the way back',
    (count) => {
      const all = many(count);
      const walk = (from: FilePage<object>, way: PageWay) => {
        const pages = [from];
        const isAtEnd = ({ start, end }: FilePage<object>) =>
          way === 'next' ? end === count : start === 0;
        for (let page = from; !isAtEnd(page); pages.push(page)) {
          page = turnPage(all, page.start, way, 4);
          expect(pages.length).toBeLessThan(count + 1);
        }
        return pages;
      };
      for (const { path } of all) {
        const first = pageAround(all, path, 4);
        const [after, before] = [walk(first, 'next'), walk(first, 'previous')];
        const seen = new Set(
          [...after, ...before].flatMap((page) => page.files),
        );
        expect(seen.size).toBe(count);
        const back = walk(after.at(-1)!, 'previous').map(placesOf);
        for (const page of after.slice(1).map(placesOf)) {
          expect(back).toContainEqual(page);
        }
      }
    },
  );

  it('are one page when all of them fit', () => {
    expect(isWhole(turnPage(many(4), 7, 'next', 4))).toBe(true);
    expect(isWhole(turnPage([], 0, 'next', 4))).toBe(true);
  });
});

describe('the title and the name of a tab that lacks files', () => {
  const range = (start: number, end: number, total = 6698) => ({
    ...{ start, end, total },
  });

  it('tell which files are open', () => {
    expect(pageTitle('#7 Work to do', range(1000, 2000))).toBe(
      '#7 · 1,001–2,000 of 6,698 · Work to do',
    );
    expect(pageTitle('#7 Work', range(1000, 1001, 1001))).toBe(
      '#7 · 1,001 of 1,001 · Work',
    );
    expect(pageTitle('c0ffee1', range(0, 1000))).toBe(
      'c0ffee1 · 1–1,000 of 6,698',
    );
    expect(pageTitle('#7 Work', range(0, 6698))).toBe('#7 Work');
    const name = cutName('own', { root: '/a' }, range(1000, 2000));
    expect(readCutName('own', name)).toEqual({
      ...{ told: expect.objectContaining({ root: '/a' }) },
      page: range(1000, 2000),
    });
  });

  it.each(['#7 Work to do', 'c0ffee1', '#7 A · 1–2 of 3 · B'])(
    'tell that a tab is one of "%s", whichever files it has',
    (title) => {
      const pages = [range(0, 1000), range(1000, 2000), range(0, 6698)];
      for (const page of [...pages, range(1000, 1001, 1001)]) {
        const label = `${pageTitle(title, page)} (1000 files)`;
        expect(wholeTitle(label)).toBe(`${title} (1000 files)`);
      }
    },
  );

  it.each([
    ['first', range(0, 1000)],
    ['middle', range(500, 1500)],
    ['last', range(6000, 6698)],
  ])('end with "%s", by which the buttons are shown', (position, page) => {
    expect(cutName('own', {}, page).path).toMatch(
      new RegExp(`^[\\w-]+\\.${position}$`),
    );
  });

  it.each<[string, unknown]>([
    ['nothing', undefined],
    ['no object', 1],
    ['nothing in it', null],
    ['a place before the first', { start: -1, end: 5, total: 9 }],
    ['a part of a place', { start: 0.5, end: 5, total: 9 }],
    ['a text', { start: '0', end: 5, total: 9 }],
    ['no file', { start: 5, end: 5, total: 9 }],
    ['more than all', { start: 0, end: 10, total: 9 }],
  ])('are refused with %s for the open files', (_, page) => {
    const query = JSON.stringify({ root: '/a', page });
    expect(readCutName('own', { scheme: 'own', query })).toBeUndefined();
  });
});
