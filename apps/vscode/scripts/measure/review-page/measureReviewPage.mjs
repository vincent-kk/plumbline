// Measures how long the page of the reviewer takes in a large pull request: for each press, each key and each message of
// the host, and for the frames while its lists scroll. The pull request is made up, so that every machine measures the
// same.
// Usage: pnpm run vscode measure:review-page [--source <checkout>] [--files 6106] [--folders 1334] [--commits 1554]
//          [--times 3] [--seconds 3] [--speed 3000]
// `--source` measures the page of another checkout of this repository, such as an earlier commit, with the pull request
// and the presses of this one. `--speed` is that of the scroll in pixels per second. It needs the browser of
// `pnpm run vscode preview:check`.
// REVIEW_PAGE_TAKES tells how long the script of an act took and how long it was until it is seen, each as the median of
// all runs, and REVIEW_PAGE_FRAMES the time between frames. Other work on the machine makes both longer; the load stands at
// the end. It ends with REVIEW_PAGE_OK, or with REVIEW_PAGE_SLOW and what took too long.
import * as esbuild from 'esbuild';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { packagesBeside } from '../bundling/packagesBeside.mjs';
import { madeUpBody, madeUpCommits, madeUpFiles } from './madeUpPull.mts';

const ROOT = path.join(import.meta.dirname, '../../..');
const PAGE = 'src/features/pull-request/view/lib/page/startReviewPage.ts';
const STYLE = 'src/features/pull-request/view/constants/reviewStyle.ts';
const FONTS = [
  'node_modules/@vscode/codicons/dist/codicon.ttf',
  'scripts/icon/font/plumbline-icons.ttf',
];
/** What takes longer than this until it is seen is felt as a wait. */
const SEEN_MS = 50;
/** A frame that takes longer than two of a screen with 60 of them is seen. */
const SLOW_MS = 33;
/** The side bar of a window on a usual screen. */
const VIEWPORT = { width: 470, height: 1250 };
/** The parts of the description. */
const BODY_PARTS = 14;

const { values } = parseArgs({
  // pnpm hands its own `--` on.
  args: process.argv.slice(2).filter((one) => one !== '--'),
  options: {
    source: { type: 'string', default: ROOT },
    files: { type: 'string', default: '6106' },
    folders: { type: 'string', default: '1334' },
    commits: { type: 'string', default: '1554' },
    times: { type: 'string', default: '3' },
    seconds: { type: 'string', default: '3' },
    speed: { type: 'string', default: '3000' },
  },
});
const number = (name) => {
  const value = Number(values[name]);
  if (!(value > 0)) {
    throw new Error(`--${name} needs a number above 0`);
  }
  return value;
};
const [files, folders, commits] = ['files', 'folders', 'commits'].map(number);
const [times, seconds, pixelsPerSecond] = ['times', 'seconds', 'speed'].map(
  number,
);
if (folders > files) {
  throw new Error('--folders are more than --files, and each has one');
}
const source = path.resolve(values.source);
if (!fs.existsSync(path.join(source, PAGE))) {
  throw new Error('--source is no checkout with a page of the reviewer');
}

/** Bundles a script of the browser. */
async function bundle(entry, format) {
  const { outputFiles } = await esbuild.build({
    ...{ absWorkingDir: ROOT, entryPoints: [entry], write: false },
    ...{ bundle: true, platform: 'browser', target: 'es2022', format },
    logLevel: 'warning',
    plugins: [
      packagesBeside(source),
      {
        name: 'measured',
        setup: (build) =>
          build.onResolve({ filter: /^measured:page$/ }, () => ({
            path: path.join(source, PAGE),
          })),
      },
    ],
  });
  return outputFiles[0].text;
}

const here = import.meta.dirname;
const code = await bundle(path.join(here, 'measuredReviewPage.mjs'), 'iife');
const styleCode = await bundle(path.join(source, STYLE), 'esm');
const { REVIEW_STYLE } = await import(
  `data:text/javascript;base64,${Buffer.from(styleCode).toString('base64')}`
);
const [usual, own] = FONTS.map((font) =>
  fs.readFileSync(path.join(ROOT, font)).toString('base64'),
);
const shell = `<!DOCTYPE html><html lang="en"><head><style>
:root { --vscode-foreground: #bfbfbf; --vscode-font-size: 13px; --vscode-font-family: sans-serif; }
@font-face { font-family: codicon; src: url("data:font/ttf;base64,${usual}"); }
@font-face { font-family: codicon; src: url("data:font/ttf;base64,${own}"); unicode-range: U+E000-E0FF; }
html { height: 100%; }${REVIEW_STYLE}</style></head>
<body class="vscode-dark"><main id="review"></main></body></html>`;

const partOf = (all, part) => {
  const sorted = all.toSorted((one, other) => one - other);
  return sorted[Math.floor((sorted.length - 1) * part)] ?? 0;
};
const load = () => os.loadavg()[0].toFixed(1);
const pull = {
  body: madeUpBody(BODY_PARTS),
  commits: madeUpCommits(commits),
  files: madeUpFiles(files, folders),
};

const slow = [];
/** The times of each act in all runs, by its name. */
const taken = new Map();
/** The frames of each list in all runs. */
const scrolled = new Map([
  ['.files', []],
  ['.commits', []],
]);
let elements = 0;
const browser = await chromium.launch();
try {
  for (let run = 1; run <= times; run += 1) {
    // Each run has a page of its own, so that none is faster because of the one before.
    const page = await browser.newPage({
      viewport: VIEWPORT,
      deviceScaleFactor: 2,
    });
    page.on('pageerror', (error) => console.error(error.message));
    await page.setContent(shell);
    await page.addScriptTag({ content: code });
    const used = await page.evaluate(
      (what) => globalThis.measured.use(what),
      pull,
    );
    elements = used.elements;
    for (const one of used.times) {
      taken.set(one.name, [...(taken.get(one.name) ?? []), one]);
    }
    for (const [list, all] of scrolled) {
      all.push(
        await page.evaluate((how) => globalThis.measured.scroll(how), {
          ...{ list, seconds, pixelsPerSecond },
        }),
      );
    }
    await page.close();
  }
} finally {
  await browser.close();
}

for (const [name, all] of taken) {
  const [script, seen] = ['script', 'seen'].map((what) =>
    partOf(
      all.map((one) => one[what]),
      0.5,
    ),
  );
  console.log(
    `REVIEW_PAGE_TAKES scriptMs=${script.toFixed(1)} seenMs=${seen.toFixed(1)} ${name}`,
  );
  if (seen > SEEN_MS) {
    slow.push(`"${name}" ${seen.toFixed(0)} ms`);
  }
}
for (const [list, runs] of scrolled) {
  const frames = runs.flatMap((one) => one.frames);
  const [median, p99, most] = [0.5, 0.99, 1].map((part) =>
    partOf(frames, part).toFixed(1),
  );
  // In the median run, since a single frame can be late for a reason outside of the page.
  const late = partOf(
    runs.map((one) => one.frames.filter((ms) => ms > SLOW_MS).length),
    0.5,
  );
  const empty = runs.reduce((sum, one) => sum + one.empty, 0);
  console.log(
    `REVIEW_PAGE_FRAMES list=${list} frames=${frames.length} medianMs=${median} p99Ms=${p99} maxMs=${most} over${SLOW_MS}=${late} withoutRow=${empty}`,
  );
  if (late > 0 || empty > 0) {
    slow.push(`the scroll of ${list}`);
  }
}
console.log(
  `REVIEW_PAGE_SUMMARY files=${files} folders=${folders} commits=${commits} runs=${times} elements=${elements} load=${load()}`,
);
console.log(
  slow.length === 0 ? 'REVIEW_PAGE_OK' : `REVIEW_PAGE_SLOW ${slow.join(', ')}`,
);
