/* global atob, performance, requestAnimationFrame, KeyboardEvent, MouseEvent -- it runs in a page */
// The page of the graph over the host of openRepository.mjs, and what is looked at while it fills. measureOpening.mjs
// bundles it, puts the page of the measured checkout in the place of `measured:page`, and calls `globalThis.opened`.
import { createGraphPage } from 'measured:page';

const WAIT_MS = 60_000;
/** After a scroll or a press, in which the host hears what is in sight. */
const REST_MS = 300;
const ARRAYS = { Uint8Array, Uint32Array };

const nextFrame = () => new Promise((done) => requestAnimationFrame(done));
const scroller = () => document.querySelector('.rows');
/** The commits on the screen, without the row of what is not committed. */
const inSight = () => {
  const { bottom, top } = scroller().getBoundingClientRect();
  return [...document.querySelectorAll('.row')].filter((one) => {
    const box = one.getBoundingClientRect();
    const isSeen = box.bottom > top + 1 && box.top < bottom - 1;
    return isSeen && one.querySelector('.id')?.textContent;
  });
};
const isFilled = () => {
  const rows = inSight();
  return rows.length > 0 && rows.every((one) => one.querySelector('.subject'));
};
/** Looks at every frame until something is so. @returns How long that took. */
const until = async (what, isSo) => {
  const from = performance.now();
  while (!isSo()) {
    if (performance.now() - from > WAIT_MS) {
      throw new Error(`waited in vain for ${what}`);
    }
    await nextFrame();
  }
  return performance.now() - from;
};

let page;
let began = 0;
let wholeMs;
/** When the page took the place of the graph that was chosen last, and when all of it was there. */
let chosen;
const parse = (text) =>
  JSON.parse(text, (_, value) =>
    typeof value?.array === 'string'
      ? new ARRAYS[value.array](
          Uint8Array.from(atob(value.bytes), (one) => one.charCodeAt(0)).buffer,
        )
      : value,
  );

globalThis.opened = {
  take(text) {
    const message = parse(text);
    page.take(message);
    if (message.kind === 'state' && message.state.reading === 'whole') {
      wholeMs ??= performance.now() - began;
    }
    if (chosen !== undefined && message.kind === 'place') {
      chosen.graph = message.graph;
    }
    if (
      chosen?.graph === message.graph &&
      message.kind === 'state' &&
      message.state.reading === 'whole'
    ) {
      chosen.isWhole = true;
    }
  },
  /** Begins, and tells when the first rows, their titles and all rows were there. */
  async open() {
    page = createGraphPage({
      page: document.querySelector('#graph'),
      post: (message) => globalThis.sayToHost(message),
    });
    began = performance.now();
    globalThis.sayToHost({ kind: 'ready' });
    const rowsMs = await until('the first rows', () => inSight().length > 0);
    const titlesMs = rowsMs + (await until('their titles', isFilled));
    await until('all rows', () => wholeMs !== undefined);
    return { rowsMs, titlesMs, wholeMs };
  },
  /**
   * Shows some branches alone, or all of them again for an empty list, as the list of the page does.
   * @param from - The place in the graph before that, and whether a commit is open there.
   * @returns When the new rows, their titles and all rows were there.
   */
  async choose(form, { isOpen, part }) {
    await globalThis.opened.jump(part);
    if (isOpen) {
      for (const kind of ['mousedown', 'click']) {
        inSight()[2].dispatchEvent(new MouseEvent(kind, { bubbles: true }));
      }
      await until('the details', () => document.querySelector('.details'));
    }
    await new Promise((done) => setTimeout(done, REST_MS));
    chosen = {};
    const from = performance.now();
    globalThis.sayToHost({ kind: 'form', form });
    await until('the place of the new graph', () => chosen.graph !== undefined);
    await nextFrame();
    const rowsMs = performance.now() - from;
    await until('the titles of the new graph', isFilled);
    const titlesMs = performance.now() - from;
    await until('all rows of the new graph', () => chosen.isWhole);
    return { rowsMs, titlesMs, wholeMs: performance.now() - from };
  },
  /** Waits for the row that another view named. @returns How long it took until it was picked and in sight, with its title. */
  picked: () =>
    until('the named commit', () =>
      inSight().some(
        (one) =>
          one.getAttribute('aria-selected') === 'true' &&
          one.querySelector('.subject'),
      ),
    ),
  /** Goes to a place at once, as with the scroll bar. @returns How long rows without a title were seen. */
  async jump(part) {
    const { clientHeight, scrollHeight } = scroller();
    scroller().scrollTop = (scrollHeight - clientHeight) * part;
    await nextFrame();
    return until('the titles of another place', isFilled);
  },
  /**
   * Scrolls down from the top without a rest, as with a wheel.
   * @returns How many rows were seen, and for each that was seen without a title how long that was: until it had one, or
   *   until it was out of sight. A frame that came late is counted too.
   */
  async scroll(pixelsPerSecond, seconds) {
    scroller().scrollTop = 0;
    const seen = new Set();
    const blank = new Map();
    const waits = [];
    let late = 0;
    const from = await nextFrame();
    for (let last = from; last - from < seconds * 1000;) {
      const now = await nextFrame();
      late += now - last > 33 ? 1 : 0;
      const rows = new Map(
        inSight().map((one) => [
          one.querySelector('.id').textContent,
          one.querySelector('.subject') !== null,
        ]),
      );
      for (const [id, began] of blank) {
        if (rows.get(id) !== false) {
          waits.push(now - began);
          blank.delete(id);
        }
      }
      for (const [id, isTitled] of rows) {
        seen.add(id);
        if (!isTitled && !blank.has(id)) {
          blank.set(id, now);
        }
      }
      scroller().scrollTop += ((now - last) / 1000) * pixelsPerSecond;
      last = now;
    }
    const now = performance.now();
    waits.push(...[...blank.values()].map((began) => now - began));
    return { seen: seen.size, waits, late };
  },
  /** Looks for a word. @returns How long it took until the number of rows was told. */
  async find(word) {
    document.querySelector('[aria-label="Find in the graph"]').click();
    const input = document.querySelector('.find input');
    input.value = word;
    input.dispatchEvent(new KeyboardEvent('input', { bubbles: true }));
    const told = () => document.querySelector('.find output').textContent;
    const ms = await until('what was found', () => /of|No/.test(told()));
    document
      .querySelector('.find')
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    return ms;
  },
};
