/* global Worker, Blob, MouseEvent, getComputedStyle, performance, requestAnimationFrame -- it runs in a page */
// The measured page of the graph and what is done in it. measureGraphPage.mjs bundles it, puts the page of the
// measured checkout in the place of `measured:page`, and calls `globalThis.measured`.
import { createGraphPage } from 'measured:page';

const WAIT_MS = 30_000;

const nextFrame = () => new Promise((done) => requestAnimationFrame(done));
const until = async (what, find) => {
  const end = performance.now() + WAIT_MS;
  for (;;) {
    const found = find();
    if (found) {
      return found;
    }
    if (performance.now() > end) {
      throw new Error(`waited in vain for ${what}`);
    }
    await nextFrame();
  }
};

/** How long the page took for each message, by its kind. */
let takes = [];
let isTold = false;
let worker;
const scroller = () => document.querySelector('.rows');
/** The height of a row, which can be another one in another checkout. */
const rowHeight = () =>
  parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--row'),
  );

globalThis.measured = {
  rowHeight,
  /** Opens a graph and waits until all of it was told. */
  async start(workerCode, commits) {
    const script = new Blob([workerCode], { type: 'text/javascript' });
    worker = new Worker(URL.createObjectURL(script));
    const page = createGraphPage({
      page: document.querySelector('#graph'),
      post: (message) => worker.postMessage(message),
      now: () => 1_800_000_000,
    });
    worker.onmessage = ({ data }) => {
      if (data.kind === 'told') {
        isTold = true;
        return;
      }
      const from = performance.now();
      page.take(data);
      takes.push({ kind: data.kind, ms: performance.now() - from });
    };
    worker.onerror = ({ message }) => {
      throw new Error(message);
    };
    worker.postMessage({ kind: 'begin', commits });
    await until('the graph', () => isTold);
  },
  /** Opens the commit of a row, as a press on it does. */
  async open(row) {
    scroller().scrollTop = row * rowHeight();
    const { bottom, top } = scroller().getBoundingClientRect();
    const middle = (top + bottom) / 2;
    const pressed = await until('a row with its title', () =>
      [...document.querySelectorAll('.row')].find((one) => {
        const box = one.getBoundingClientRect();
        const isThere = box.top <= middle && box.bottom > middle;
        return isThere && /[a-z]/i.test(one.textContent);
      }),
    );
    for (const kind of ['mousedown', 'click']) {
      pressed.dispatchEvent(new MouseEvent(kind, { bubbles: true, button: 0 }));
    }
    await until('the details', () => document.querySelector('.details main'));
  },
  /**
   * Scrolls evenly and gives the time between the frames, and that of each message.
   * @param everyMs - When given, the graph is read again meanwhile, with a piece each so many milliseconds.
   */
  async scroll({ everyMs, pixelsPerSecond, seconds }) {
    takes = [];
    isTold = everyMs === undefined;
    if (!isTold) {
      worker.postMessage({ kind: 'read-again', everyMs });
    }
    const frames = [];
    const began = await nextFrame();
    for (let last = began; last - began < seconds * 1000 || !isTold;) {
      const now = await nextFrame();
      frames.push(now - last);
      scroller().scrollTop += ((now - last) / 1000) * pixelsPerSecond;
      last = now;
    }
    const isOpen = document.querySelector('.details') !== null;
    return { frames, takes, isOpen, top: scroller().scrollTop };
  },
};
