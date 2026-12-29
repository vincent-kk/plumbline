// Measures how evenly the page of the branch graph scrolls while a commit is open, first alone and then while the
// graph is read again and its pieces and states come. The graph is made up, so that every machine measures the same.
// Usage: pnpm run vscode measure:graph-page [--source <checkout>] [--commits 94000] [--row 50000] [--times 5]
//          [--seconds 3] [--every 100] [--speed 3000]
//        pnpm run vscode measure:graph-page --repository <folder> [--source <checkout>] [--times 5] [--only-opening | --seek 0.98 | --choose <branch>,<branch> [--choose-at 0.02] [--choose-open]]
// `--source` measures the page of another checkout of this repository, such as a worktree of an earlier commit, with
// the graph and the presses of this one. `--every` is the time between two pieces in milliseconds and `--speed` that
// of the scroll in pixels per second. It needs the browser of `pnpm run vscode preview:check`.
// `--repository` measures instead how a real one opens, with the host and git of the measured checkout behind the page;
// see opening/measureOpening.mjs. It is only read. `--only-opening` leaves out what comes after all rows, to open it often.
// `--seek` measures instead how long it takes to the commit with this part of the others above it.
// `--choose` measures instead what follows when branches are chosen: a branch by its whole name, one more with each comma, and
// all of them again at the end. Each is chosen from the top of the graph, or from the place that `--choose-at` names as a part of
// its height; with `--choose-open` a commit in sight is open.
// `--against <checkout>` measures the opening of another checkout as well, in turns with that of `--source`.
// GRAPH_PAGE_FRAMES tells the time between frames, which other work on the machine makes longer; the load stands at
// the end of the line. GRAPH_PAGE_TAKES tells how long the page itself took for the messages of a kind.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { bundleMeasured } from './bundling/bundleMeasured.mjs';
import { GRAPH_PAGE, graphPageShell } from './bundling/graphPageShell.mjs';
import { measureOpening } from './opening/measureOpening.mjs';

const ROOT = path.join(import.meta.dirname, '../../..');
/** A frame that takes longer than two of a screen with 60 of them is seen. */
const SLOW_MS = 33;
const { values } = parseArgs({
  // pnpm hands its own `--` on.
  args: process.argv.slice(2).filter((one) => one !== '--'),
  options: {
    source: { type: 'string', default: ROOT },
    commits: { type: 'string', default: '94000' },
    row: { type: 'string', default: '50000' },
    times: { type: 'string', default: '5' },
    seconds: { type: 'string', default: '3' },
    every: { type: 'string', default: '100' },
    speed: { type: 'string', default: '3000' },
    repository: { type: 'string' },
    'only-opening': { type: 'boolean', default: false },
    seek: { type: 'string' },
    against: { type: 'string' },
    choose: { type: 'string' },
    'choose-at': { type: 'string', default: '0' },
    'choose-open': { type: 'boolean', default: false },
  },
});
const number = (name) => {
  const value = Number(values[name]);
  if (!(value > 0)) {
    throw new Error(`--${name} needs a number above 0`);
  }
  return value;
};
const [commits, row, times] = ['commits', 'row', 'times'].map(number);
const [seconds, everyMs, pixelsPerSecond] = ['seconds', 'every', 'speed'].map(
  number,
);
if (row >= commits) {
  throw new Error('--row lies below the last commit');
}
const source = path.resolve(values.source);
if (!fs.existsSync(path.join(source, GRAPH_PAGE))) {
  throw new Error('--source is no checkout with a page of the graph');
}

const here = import.meta.dirname;
if (values.repository !== undefined) {
  const measure = (checkout, runs) =>
    measureOpening({
      ...{ source: checkout, times: runs, repository: values.repository },
      isOnlyOpening: values['only-opening'],
      ...(values.seek !== undefined && { seekAt: Number(values.seek) }),
      ...(values.choose !== undefined && {
        branches: values.choose.split(','),
        from: {
          part: Number(values['choose-at']),
          isOpen: values['choose-open'],
        },
      }),
    });
  if (values.against === undefined) {
    await measure(source, times);
  } else {
    // In turns, so that both have the same load.
    for (let run = 1; run <= times; run += 1) {
      for (const [name, checkout] of [
        ['against', path.resolve(values.against)],
        ['source', source],
      ]) {
        console.log(`GRAPH_OPENING_OF ${name}`);
        await measure(checkout, 1);
      }
    }
  }
  process.exit();
}
const pageCode = await bundleMeasured(
  source,
  path.join(here, 'measuredGraphPage.mjs'),
  { format: 'iife', measured: { 'measured:page': GRAPH_PAGE } },
);
const workerCode = await bundleMeasured(
  source,
  path.join(here, 'graphPageHost.mjs'),
  { format: 'iife' },
);
const shell = await graphPageShell(source);

const partOf = (all, part) => {
  const sorted = all.toSorted((one, other) => one - other);
  return sorted[Math.floor((sorted.length - 1) * part)] ?? 0;
};
const load = () => os.loadavg()[0].toFixed(1);
/** Prints a run and gives how many of its frames were slow. */
function print(run, name, { frames, takes }) {
  const slow = frames.filter((ms) => ms > SLOW_MS).length;
  const [median, p99, most] = [0.5, 0.99, 1].map((part) =>
    partOf(frames, part).toFixed(1),
  );
  console.log(
    `GRAPH_PAGE_FRAMES run=${run} case=${name} frames=${frames.length} medianMs=${median} p99Ms=${p99} maxMs=${most} over${SLOW_MS}=${slow} load=${load()}`,
  );
  for (const kind of ['rows', 'state', 'place', 'texts']) {
    const all = takes.filter((one) => one.kind === kind).map(({ ms }) => ms);
    if (all.length > 0) {
      console.log(
        `GRAPH_PAGE_TAKES run=${run} case=${name} kind=${kind} count=${all.length} medianMs=${partOf(all, 0.5).toFixed(2)} maxMs=${partOf(all, 1).toFixed(2)}`,
      );
    }
  }
  return slow;
}

const browser = await chromium.launch();
try {
  const slow = { alone: [], reading: [] };
  for (let run = 1; run <= times; run += 1) {
    // Each run has a page of its own, so that none is faster because of the one before.
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    // An error in the worker would else only be seen as a wait that ends in vain.
    page.on('pageerror', (error) => console.error(error.message));
    await page.setContent(shell);
    await page.addScriptTag({ content: pageCode });
    await page.evaluate(
      ([code, count]) => globalThis.measured.start(code, count),
      [workerCode, commits],
    );
    await page.evaluate((at) => globalThis.measured.open(at), row);
    const rowHeight = await page.evaluate(() =>
      globalThis.measured.rowHeight(),
    );
    for (const [name, more] of Object.entries({
      alone: {},
      reading: { everyMs },
    })) {
      const measured = await page.evaluate(
        (how) => globalThis.measured.scroll(how),
        { seconds, pixelsPerSecond, ...more },
      );
      if (!measured.isOpen || measured.top <= row * rowHeight) {
        throw new Error(`the open commit or the place was lost in ${name}`);
      }
      slow[name].push(print(run, name, measured));
    }
    await page.close();
  }
  for (const [name, all] of Object.entries(slow)) {
    console.log(
      `GRAPH_PAGE_SUMMARY case=${name} commits=${commits} row=${row} runs=${times} over${SLOW_MS}Median=${partOf(all, 0.5)} over${SLOW_MS}Each=${all.join(',')}`,
    );
  }
} finally {
  await browser.close();
}
