// filid:contract AC-page-kit-counts
import { afterEach, expect, it, vi } from 'vitest';
import { lineCounts } from '../lib/lineCounts';

/** An element as far as it is needed here, which a test without a browser can read. */
const made = () => ({
  ...{ className: '', children: [] as unknown[] },
  append(...all: unknown[]) {
    this.children.push(...all);
  },
});
afterEach(() => vi.unstubAllGlobals());

it.each([
  [3, 1, ['plus +3', 'minus −1']],
  [3, 0, ['plus +3']],
  [0, 2, ['minus −2']],
  [0, 0, []],
  [undefined, undefined, []],
])('draws %s added and %s removed lines', (added, removed, texts) => {
  vi.stubGlobal('document', { createElement: made });
  const drawn = lineCounts(added, removed) as unknown as ReturnType<
    typeof made
  >;
  const parts = drawn.children as ReturnType<typeof made>[];
  expect(drawn.className).toBe('line-counts');
  expect(
    parts.map(({ children, className }) => `${className} ${children.join('')}`),
  ).toEqual(texts);
});
