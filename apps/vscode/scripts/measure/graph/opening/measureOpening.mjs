// Measures how a real repository opens in the graph, from the moment the page is ready: the page of a checkout in a
// browser, before the host and the git of the same checkout. VS Code's own way between the two is left out, as is the
// time that it needs for a tab; the window test measures these (`pnpm run test:extension --graph-source`).
// GRAPH_OPENING tells when the first rows, the titles beside them and all rows were drawn. GRAPH_OPENING_GIT tells the
// calls of git until then, from when each was asked for to its end. GRAPH_OPENING_JUMP tells how long rows without a
// title were seen after a jump to another place, `soon` after all rows came and `later` when nothing goes on any more.
// GRAPH_OPENING_CALLS tells how often git was called until the end of the jumps, and the longest calls.
// GRAPH_OPENING_SEEK stands alone with `--seek`: how long it takes to a commit that another view names, `closedMs` for a
// page that is opened for it and `openMs` for one that shows the top of the whole graph.
// GRAPH_OPENING_CHOICE stands alone with `--choose`: when the new rows, their titles and all rows were drawn after each choice of
// branches, and in milliseconds since the host heard of it when git was asked and answered, and when the first rows and texts were told.
// GRAPH_OPENING_SCROLL tells of a scroll without a rest that begins as soon as all rows came: how many rows were seen,
// how many of them without a title, for how long, and the frames above 33 ms. GRAPH_OPENING_FIND tells how long a first
// and a second search took.
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';
import { chromium } from 'playwright';
import { bundleMeasured } from '../bundling/bundleMeasured.mjs';
import { GRAPH_PAGE, graphPageShell } from '../bundling/graphPageShell.mjs';

const HOST_PARTS = {
  'measured:host': 'src/features/graph/host/lib/createGraphHost.ts',
  'measured:git': '../../packages/core/src/tools/git/index.ts',
  'measured:commits': '../../packages/core/src/tools/blame-engine/index.ts',
  'measured:store':
    '../../packages/core/src/tools/cache-store/lib/memory/createMemoryCacheStore.ts',
  'measured:tracer': '../../packages/core/src/tools/pr-trace/index.ts',
};
/** The places of the graph that are gone to, as parts of its height. */
const SOON = [0.5, 0.9, 0.2];
const LATER = [0.35, 0.75, 0.6, 1];
/** In pixels per second: a hand that turns a wheel, one that swipes on, and more than any does for long. */
const SPEEDS = [3000, 12_000, 60_000];
const SCROLL_SECONDS = 5;
/** Before each choice, so that what the one before began is over. */
const CHOICE_REST_MS = 1500;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const middle = (all) =>
  all.toSorted((one, other) => one - other)[(all.length - 1) >> 1] ?? 0;
const round = (ms) => Math.round(ms);
/** Tells how many of the rows that were seen had no title, and for how long. */
const blankOf = (speed, rows, waits) =>
  `speed=${speed} rows=${rows} blank=${((100 * waits.length) / rows).toFixed(1)}% medianMs=${round(middle(waits))} maxMs=${round(Math.max(0, ...waits))}`;

/** Arrays of numbers go to a page of VS Code as bytes. */
const textOf = (message) =>
  JSON.stringify(message, (_, value) =>
    ArrayBuffer.isView(value)
      ? {
          array: value.constructor.name,
          bytes: Buffer.from(
            ...[value.buffer, value.byteOffset, value.byteLength],
          ).toString('base64'),
        }
      : value,
  );

/** Gives the commit that has a part of all others above it. */
function commitAt(root, part) {
  const git = (...args) =>
    execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
  const all = ['--branches', '--tags', '--remotes'];
  const count = Number(git('rev-list', '--count', ...all));
  const above = Math.floor((count - 1) * part);
  return git('rev-list', '--date-order', '-1', `--skip=${above}`, ...all);
}

/** Loads the host of a checkout into this process. */
async function loadHost(source) {
  const here = import.meta.dirname;
  const code = await bundleMeasured(
    source,
    path.join(here, 'openRepository.mjs'),
    { format: 'cjs', measured: HOST_PARTS },
  );
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-opening-'));
  try {
    const file = path.join(folder, 'host.cjs');
    fs.writeFileSync(file, code);
    return createRequire(file)(file);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * Opens the repository several times, each time in a page and before a host that know nothing of it.
 * @param options.source - The checkout whose code is measured.
 * @param options.seekAt - Goes to the commit with this part of the others above it, and measures nothing else.
 * @param options.branches - Shows the first of these branches alone, then one more each time, then all, and measures nothing else.
 * @param options.from - Where the page is when they are chosen: a part of the height, and whether a commit is open.
 * @param options.isOnlyOpening - Whether nothing is measured after all rows came.
 */
export async function measureOpening({
  branches,
  from: chosenFrom,
  isOnlyOpening,
  repository,
  seekAt,
  source,
  times,
}) {
  const { openRepository } = await loadHost(source);
  const pageCode = await bundleMeasured(
    source,
    path.join(import.meta.dirname, 'openedPage.mjs'),
    { format: 'iife', measured: { 'measured:page': GRAPH_PAGE } },
  );
  const shell = await graphPageShell(source);
  const root = fs.realpathSync(repository);
  const named = seekAt === undefined ? undefined : commitAt(root, seekAt);
  const browser = await chromium.launch();
  const all = { rows: [], titles: [], whole: [], soon: [], later: [] };
  const choices = new Map();
  const scrolls = SPEEDS.map(() => ({ rows: 0, waits: [] }));
  try {
    for (let run = 1; run <= times; run += 1) {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
      });
      page.on('pageerror', (error) => console.error(error.message));
      let hear = () => undefined;
      await page.exposeFunction('sayToHost', (message) => hear(message));
      await page.setContent(shell);
      await page.addScriptTag({ content: pageCode });
      const heapMb = () => process.memoryUsage().heapUsed / 1024 ** 2;
      const before = heapMb();
      let bytes = 0;
      const post = (message) => {
        const text = textOf(message);
        bytes += text.length;
        told.push({ kind: message.kind, at: host.now() });
        if (message.kind === 'form' || message.kind === 'opened') {
          form = message.form;
        }
        page
          .evaluate((one) => globalThis.opened.take(one), text)
          .catch((error) => {
            // An answer that was on its way when the page was closed is for nobody.
            if (!isClosed) {
              throw error;
            }
          });
        if (message.kind === 'opened') {
          token = message.token;
        }
      };
      let token;
      let form;
      const told = [];
      let isClosed = false;
      let request = 0;
      const host = openRepository(root, os.availableParallelism(), post);
      hear = (message) =>
        host.hear({ token, request: (request += 1), ...message });
      const close = async () => {
        isClosed = true;
        host.close();
        await page.close();
      };
      if (named !== undefined) {
        host.seek(named);
        const [{ rowsMs, wholeMs }, closedMs] = await page.evaluate(() =>
          Promise.all([globalThis.opened.open(), globalThis.opened.picked()]),
        );
        await page.evaluate(() => globalThis.opened.jump(0));
        const from = performance.now();
        host.seek(named);
        await page.evaluate(() => globalThis.opened.picked());
        const openMs = performance.now() - from;
        console.log(
          `GRAPH_OPENING_SEEK run=${run} closedMs=${round(closedMs)} openMs=${round(openMs)} rowsMs=${round(rowsMs)} allRowsMs=${round(wholeMs)} load=${os.loadavg()[0].toFixed(1)}`,
        );
        await close();
        continue;
      }
      const { rowsMs, titlesMs, wholeMs } = await page.evaluate(() =>
        globalThis.opened.open(),
      );
      all.rows.push(rowsMs);
      all.titles.push(titlesMs);
      all.whole.push(wholeMs);
      console.log(
        `GRAPH_OPENING run=${run} rowsMs=${round(rowsMs)} titlesMs=${round(titlesMs)} allRowsMs=${round(wholeMs)} load=${os.loadavg()[0].toFixed(1)}`,
      );
      console.log(
        `GRAPH_OPENING_GIT run=${run} ${host.calls.map(({ asked, ended, name }) => `${name}=${round(asked)}-${ended === undefined ? '' : round(ended)}`).join(' ')}`,
      );
      if (branches !== undefined) {
        const steps = branches.map((_, at) => branches.slice(0, at + 1));
        for (const onlyBranches of [...steps, []]) {
          await pause(CHOICE_REST_MS);
          const [calls, messages] = [host.calls.length, told.length];
          const ms = await page.evaluate(
            ([next, where]) => globalThis.opened.choose(next, where),
            [{ ...form, onlyBranches }, chosenFrom],
          );
          // The page scrolled and rested before it chose.
          const from = told
            .slice(messages)
            .find((one) => one.kind === 'form').at;
          const name = onlyBranches.length || 'all';
          const first = (kind) =>
            told.slice(messages).find((one) => one.kind === kind)?.at;
          const since = (at) => (at === undefined ? 'none' : round(at - from));
          const git = host.calls
            .slice(calls)
            .map(
              (one) => `${one.name}=${since(one.asked)}-${since(one.ended)}`,
            );
          choices.set(name, [...(choices.get(name) ?? []), ms]);
          console.log(
            `GRAPH_OPENING_CHOICE run=${run} branches=${name} rowsMs=${round(ms.rowsMs)} titlesMs=${round(ms.titlesMs)} allRowsMs=${round(ms.wholeMs)} toldRefs=${since(first('refs'))} toldRows=${since(first('rows'))} toldTexts=${since(first('texts'))} ${git.join(' ')} load=${os.loadavg()[0].toFixed(1)}`,
          );
        }
        await close();
        continue;
      }
      if (isOnlyOpening) {
        await close();
        continue;
      }
      for (const [at, speed] of SPEEDS.entries()) {
        const { late, seen, waits } = await page.evaluate(
          ([fast, seconds]) => globalThis.opened.scroll(fast, seconds),
          [speed, SCROLL_SECONDS],
        );
        scrolls[at].rows += seen;
        scrolls[at].waits.push(...waits);
        console.log(
          `GRAPH_OPENING_SCROLL run=${run} ${blankOf(speed, seen, waits)} over33=${late}`,
        );
      }
      const jump = (part) =>
        page.evaluate((to) => globalThis.opened.jump(to), part);
      for (const [name, parts] of Object.entries({
        soon: SOON,
        later: LATER,
      })) {
        const took = [];
        for (const part of parts) {
          took.push(await jump(part));
        }
        all[name].push(...took);
        console.log(
          `GRAPH_OPENING_JUMP run=${run} when=${name} ms=${took.map(round).join(',')}`,
        );
        await pause(3000);
      }
      const counts = Map.groupBy(host.calls, ({ name }) => name);
      const longest = host.calls
        .filter(({ ended }) => ended !== undefined)
        .toSorted((a, b) => b.ended - b.asked - (a.ended - a.asked))
        .slice(0, 5);
      console.log(
        `GRAPH_OPENING_CALLS run=${run} ${[...counts].map(([name, calls]) => `${name}=${calls.length}`).join(' ')} longest=${longest.map(({ asked, ended, name }) => `${name}:${round(ended - asked)}`).join(',')}`,
      );
      const finds = [];
      for (const word of ['fix', 'test']) {
        finds.push(
          await page.evaluate((one) => globalThis.opened.find(one), word),
        );
      }
      console.log(
        `GRAPH_OPENING_FIND run=${run} firstMs=${round(finds[0])} secondMs=${round(finds[1])} heapMb=${round(before)}-${round(heapMb())} toldMb=${(bytes / 1024 ** 2).toFixed(1)}`,
      );
      await close();
    }
    if (named !== undefined) {
      return;
    }
    console.log(
      `GRAPH_OPENING_SUMMARY runs=${times} ${Object.entries(all)
        .filter(([, ms]) => ms.length > 0)
        .map(([name, ms]) => `${name}Ms=${round(middle(ms))}`)
        .join(' ')}`,
    );
    choices.forEach((taken, name) =>
      console.log(
        `GRAPH_OPENING_CHOICE_SUMMARY branches=${name} ${['rowsMs', 'titlesMs', 'wholeMs'].map((one) => `${one}=${round(middle(taken.map((ms) => ms[one])))}`).join(' ')}`,
      ),
    );
    scrolls.forEach(
      ({ rows, waits }, at) =>
        rows > 0 &&
        console.log(
          `GRAPH_OPENING_SCROLL_SUMMARY ${blankOf(SPEEDS[at], rows, waits)}`,
        ),
    );
  } finally {
    await browser.close();
  }
}
