// filid:contract AC-extension-icon-font
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FONT, readIcons } from '../lib/iconFiles.mjs';
import { makeIconFont } from '../lib/makeIconFont.mjs';
import { outlines } from '../lib/outlines.mjs';
import { readDrawing } from '../lib/readDrawing.mjs';

const svg = (paths: string, box = '0 0 10 10') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${paths}</svg>`;
type Point = { place: [number, number]; isOn: boolean };
const pointsOf = (paths: string) =>
  readDrawing(svg(paths)).shapes.flatMap((shape) =>
    outlines(shape),
  ) as Point[][];
/** The least and the largest x and y of points, in tenths. */
const boundsOf = (points: readonly Point[]) => {
  const [xs, ys] = [0, 1].map((at) => points.map(({ place }) => place[at]!));
  return [xs, ys]
    .flatMap((all = []) => [Math.min(...all), Math.max(...all)])
    .map((one) => Math.round(one * 10) / 10);
};
/** Above 0 for what goes around to the right. */
const areaOf = (points: readonly Point[]) =>
  points.reduce((sum, { place: [x, y] }, at) => {
    const [nextX, nextY] = points[(at + 1) % points.length]!.place;
    return sum + (x * nextY - nextX * y) / 2;
  }, 0);

describe('the font of the own icons', () => {
  it('is the one that its drawings give, for every icon of the manifest', () => {
    const icons = readIcons();
    expect(icons.length).toBeGreaterThan(0);
    const family = path.basename(FONT, '.ttf');
    // `pnpm run vscode draw:icon-font` makes it anew.
    expect(fs.readFileSync(FONT).equals(makeIconFont(family, icons))).toBe(
      true,
    );
  });

  it('has a filled path as it is, around to the right whichever way it was drawn', () => {
    for (const d of ['M1 1H4V3H1Z', 'M1 1V3H4V1Z']) {
      const [outline = []] = pointsOf(`<path d="${d}"/>`);
      expect(boundsOf(outline)).toEqual([1, 4, 1, 3]);
      expect(areaOf(outline)).toBeCloseTo(6);
    }
  });

  it('has a hole go around the other way', () => {
    const [outer = [], hole = []] = pointsOf(
      '<path d="M0 0H9V9H0Z M3 3V6H6V3Z"/>',
    );
    expect([areaOf(outer), areaOf(hole)].map(Math.round)).toEqual([81, -9]);
  });

  it('has a line with round ends, and one around what is filled', () => {
    const line = 'stroke="currentColor" stroke-width="2"';
    const [open = []] = pointsOf(
      `<path d="M2 5H8" fill="none" ${line} stroke-linecap="round"/>`,
    );
    expect(boundsOf(open)).toEqual([1, 9, 4, 6]);
    expect(areaOf(open)).toBeGreaterThan(12);
    const [around = []] = pointsOf(
      `<path d="M2 2H8V8H2Z" ${line} stroke-linejoin="round"/>`,
    );
    expect(boundsOf(around)).toEqual([1, 9, 1, 9]);
    // The corners are round: nothing is as far out as a sharp one would be.
    expect(
      Math.min(...around.map(({ place: [x, y] }) => x + y)),
    ).toBeGreaterThan(2.5);
  });

  it('has the part of a circle that SVG means', () => {
    const arcs = [
      ['0 0', [2, 5, 2, 5]],
      ['1 1', [2, 8, 2, 8]],
    ] as const;
    for (const [flags, bounds] of arcs) {
      const [outline = []] = pointsOf(
        `<path d="M5 2A3 3 0 ${flags} 2 5L5 5Z"/>`,
      );
      expect(boundsOf(outline.filter(({ isOn }) => isOn)), flags).toEqual(
        bounds,
      );
    }
  });

  it.each([
    ['another element', '<circle cx="1" cy="1" r="1"/>'],
    ['another attribute', '<path d="M1 1H2V2Z" transform="scale(2)"/>'],
    ['another command', '<path d="M1 1q1 1 2 2Z"/>'],
    ['an arc of no circle', '<path d="M1 1A2 1 0 0 1 3 3Z"/>'],
    ['a line with flat ends', '<path d="M1 1H2" fill="none" stroke="red"/>'],
    [
      'a line around an empty place',
      '<path d="M1 1H2V2Z" fill="none" stroke="red" stroke-linejoin="round"/>',
    ],
  ])('is not made from a drawing with %s', (_, paths) => {
    expect(() => pointsOf(paths)).toThrow();
  });

  it('is not made from a drawing that is not square', () => {
    expect(() => readDrawing(svg('', '0 0 10 9'))).toThrow('not square');
  });
});
