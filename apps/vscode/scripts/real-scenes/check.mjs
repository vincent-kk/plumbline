/* global getComputedStyle -- `runsOut` runs in the page */
// `pnpm run vscode scenes:real --repository cli/cli[,…] [--each 2]`, or `--again` alone: draws the hover
// for lines of real public repositories and looks for what is wrong with it. It first collects the
// lines (collect/collectCases.ts), which clones the repositories and asks GitHub without a
// sign-in; `--again` draws what was collected before and leaves this machine alone. Everything
// goes to out/real-scenes/: a picture and the text of each hover, and report.json with the faults.
// It ends by itself with REAL_SCENES_OK or REAL_SCENES_FOUND.
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { chromium } from 'playwright';
import { readAnchor } from '../preview/lib/check/readAnchor.mjs';
import { readTidiness } from '../preview/lib/check/readTidiness.mjs';
import {
  headlessBrowser,
  webBuild,
} from '../preview/lib/parts/previewParts.mjs';
import { ROOT } from '../preview/lib/paths.mjs';
import { startServer } from '../preview/lib/startServer.mjs';
import { buildScenes } from './lib/buildScenes.mjs';
import { findFaults, findNotes } from './lib/findFaults.mjs';

const OUT = path.join(ROOT, 'out/real-scenes');
const CASES = path.join(OUT, 'cases.json');
const PLACES = {
  extension: path.join(OUT, 'drawn/extension'),
  workspace: path.join(OUT, 'drawn/workspace'),
};
const SCREENS = path.join(OUT, 'screens');
const SHOW_MS = 15_000;
/** Longer than the hover waits for its reads, so that all of it is there. */
const HOVER_MS = 700;
const HOVER_TRIES = 4;
const OFFLINE =
  '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE *.localhost , EXCLUDE 127.0.0.1';

const args = process.argv.slice(2);
const isAgain = args.includes('--again');
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const until = async (ask, ms) => {
  const end = Date.now() + ms;
  let answer = await ask();
  while (!answer && Date.now() < end) {
    await pause(50);
    answer = await ask();
  }
  return answer;
};
const stops = [];
const stopAll = async () => {
  for (const stop of stops.splice(0).reverse()) {
    await stop();
  }
};
for (const [signal, code] of [
  ['SIGINT', 130],
  ['SIGHUP', 129],
  ['SIGTERM', 143],
]) {
  process.on(signal, () => void stopAll().finally(() => process.exit(code)));
}

/** Tells whether the text at the end of a line that ends in the window goes past its edge. */
const runsOut = (page) =>
  page.evaluate(() => {
    const editor = document.querySelector('.editor-instance .overflow-guard');
    const { right } = editor.getBoundingClientRect();
    return [...editor.querySelectorAll('.view-lines span')]
      .filter((one) => getComputedStyle(one, '::after').content.startsWith('"'))
      .map((one) => one.getBoundingClientRect())
      .some((box) => box.left < right && box.right > right);
  });

/** Runs a program of the repository to its end; a stop of this one stops it too. */
async function run(...command) {
  const child = spawn(process.execPath, command, {
    ...{ cwd: ROOT, stdio: 'inherit' },
  });
  const ended = new Promise((done) => child.once('exit', done));
  stops.push(() => {
    child.kill();
    return ended;
  });
  return ended;
}

/** Opens the page and draws each case in turn. */
async function draw(address, cases) {
  const browser = await chromium.launch({ args: [OFFLINE] });
  stops.push(() => browser.close());
  const page = await browser.newPage({
    ...{ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
    ...{ locale: 'en-US', timezoneId: 'UTC' },
    ...{ colorScheme: 'dark', reducedMotion: 'reduce' },
  });
  const shown = [];
  const problems = [];
  const hear = (message) => {
    const said = message.text();
    const [, name] = /PREVIEW_SCENE (\S+) SHOWN/.exec(said) ?? [];
    if (name !== undefined) {
      shown.push(name);
    } else if (/plumbline-preview.*(?:fail|error)/i.test(said)) {
      problems.push(said);
    }
  };
  page.context().on('console', hear);
  page.on('worker', (worker) => worker.on('console', hear));
  await page.goto(address);
  if (!(await until(async () => shown.includes('ready'), 60_000))) {
    throw new Error(`the scenes did not start\n${problems.join('\n')}`);
  }
  const found = [];
  for (const [at, real] of cases.entries()) {
    // A key pressed too early is lost, and one too many would pass a case over.
    await until(async () => {
      if (!shown.includes(String(at))) {
        await page.keyboard.press('Control+Alt+n');
        await until(async () => shown.includes(String(at)), SHOW_MS / 3);
      }
      return shown.includes(String(at));
    }, SHOW_MS);
    await page.mouse.move(0, 0);
    // A hover closes when code lenses come and move its line, so it is opened again.
    const hasHover = async () => (await readAnchor(page, 'hover')) !== '';
    for (let tries = 0; tries < HOVER_TRIES; tries++) {
      await until(hasHover, HOVER_MS * 2);
      await pause(HOVER_MS);
      if (await hasHover()) {
        break;
      }
      await page.keyboard.press('Control+Alt+p');
    }
    const drawn = {
      hover: await readAnchor(page, 'hover'),
      lineEnd: await readAnchor(page, 'line-end'),
      untidy: (await readTidiness(page))?.wrong ?? [],
    };
    const faults = findFaults(real, drawn);
    const notes = findNotes(real, await runsOut(page));
    const name = `${String(at + 1).padStart(2, '0')}-${real.title.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}`;
    await page.screenshot({ path: path.join(SCREENS, `${name}.png`) });
    fs.writeFileSync(path.join(SCREENS, `${name}.txt`), drawn.hover);
    found.push({
      title: real.title,
      picture: `${name}.png`,
      faults,
      notes,
    });
    console.log(
      `${faults.length === 0 ? 'ok   ' : 'FOUND'} ${real.title}${faults.map((one) => `\n      ${one}`).join('')}`,
    );
  }
  return found;
}

let verdict = 'REAL_SCENES_FAILED';
try {
  if (![webBuild(), ...headlessBrowser()].every(({ isThere }) => isThere())) {
    throw new Error(
      'Something is missing. Run `pnpm run vscode preview:setup`, then this.',
    );
  }
  if (!isAgain) {
    const collect = 'scripts/real-scenes/collect/collectCases.ts';
    const status = await run(
      'scripts/measure/runMeasure.mjs',
      collect,
      ...args,
    );
    if (status !== 0) {
      throw new Error('the lines could not be collected');
    }
  }
  if (!fs.existsSync(CASES)) {
    throw new Error('Nothing was collected yet. Run this without --again.');
  }
  const { cases } = JSON.parse(fs.readFileSync(CASES, 'utf8'));
  if (cases.length === 0) {
    throw new Error('No line has an answer yet. Run this again in an hour.');
  }
  fs.rmSync(SCREENS, { recursive: true, force: true });
  fs.mkdirSync(SCREENS, { recursive: true });
  await buildScenes(PLACES, CASES);
  const server = await startServer(PLACES);
  stops.push(server.stop);
  const found = await draw(server.address, cases);
  fs.writeFileSync(
    path.join(OUT, 'report.json'),
    `${JSON.stringify(found, null, 2)}\n`,
  );
  const faulty = found.filter(({ faults }) => faults.length > 0).length;
  for (const note of new Set(found.flatMap(({ notes }) => notes))) {
    const times = found.filter(({ notes }) => notes.includes(note)).length;
    console.log(`Note: ${note} (${times} of ${found.length})`);
  }
  console.log(`Pictures: ${SCREENS}`);
  verdict =
    faulty === 0
      ? `REAL_SCENES_OK scenes=${found.length}`
      : `REAL_SCENES_FOUND faulty=${faulty} scenes=${found.length}`;
  process.exitCode = faulty === 0 ? 0 : 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await stopAll();
}
console.log(verdict);
