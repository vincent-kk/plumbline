/* global getComputedStyle, requestAnimationFrame -- what is given to `evaluate` runs in the page */
// `pnpm run vscode preview:check [--scene <text>] [--theme <name>] [--width <pixels>]`: shows every scene in a browser without
// a window and checks that each has its text. It writes a picture of each to
// out/preview/screens/ and ends by itself. No request leaves this machine.
// With a theme, named by its id such as "Light 2026" or "Default High Contrast", the pictures go
// to a folder of its name. The scenes with a theme of their own are left out then. With a width the window
// is as wide, and the pictures go to a folder that ends with it.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { buildPreview } from './lib/build/buildPreview.mjs';
import { writeBuildMark } from './lib/build/writeBuildMark.mjs';
import { branchStep } from './lib/check/branchSteps.mjs';
import { dragBarWhile } from './lib/check/dragBarWhile.mjs';
import { findDrawnFrame } from './lib/check/findDrawnFrame.mjs';
import { loadScenes } from './lib/check/loadScenes.mjs';
import { forgetOpened } from './lib/check/openedAddresses.mjs';
import { keepBusy } from './lib/check/keepBusy.mjs';
import { pressWhile, showAgain } from './lib/check/pressWhile.mjs';
import { readAnchor } from './lib/check/readAnchor.mjs';
import { readContrast } from './lib/check/readContrast.mjs';
import { readCrookedIcons } from './lib/check/readCrookedIcons.mjs';
import { readCrowdedBar } from './lib/check/readCrowdedBar.mjs';
import { readEmptyIcons } from './lib/check/readEmptyIcons.mjs';
import { readDrawnTargets, readTargets } from './lib/check/readTargets.mjs';
import { readTidiness } from './lib/check/readTidiness.mjs';
import { scrollAndPress } from './lib/check/scrollAndPress.mjs';
import { scrollWhile } from './lib/check/scrollWhile.mjs';
import { themeKinds } from './lib/check/themeKinds.mjs';
import { headlessBrowser, webBuild } from './lib/parts/previewParts.mjs';
import { CHECKED, OUT } from './lib/paths.mjs';
import { createStops } from './lib/createStops.mjs';
import { startServer } from './lib/startServer.mjs';
import { pause, until } from './lib/until.mjs';
import { chooseScene } from './lib/window/chooseScene.mjs';
import { OFFLINE, openPreview } from './lib/window/openPreview.mjs';

const {
  scene: wanted,
  theme,
  width,
} = parseArgs({
  options: {
    scene: { type: 'string', default: '' },
    theme: { type: 'string', default: '' },
    width: { type: 'string', default: '' },
  },
}).values;
const slug = (text) => text.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-');
if (![webBuild(), ...headlessBrowser()].every(({ isThere }) => isThere())) {
  console.error(
    'Something is missing. Run `pnpm run vscode preview:setup`, then this.',
  );
  process.exit(1);
}

const kinds = themeKinds();
if (theme !== '' && !kinds.has(theme)) {
  console.error(
    `No theme has the id "${theme}". There are: ${[...kinds.keys()].join(', ')}`,
  );
  process.exit(1);
}
/** Without a theme the browser asks for a dark one. */
const kind = kinds.get(theme) ?? 'dark';
/** Whether a scene can be shown: one with a theme of its own is checked in the run without a theme. */
const isShowable = ({ settings = {} }) =>
  theme === '' || !('workbench.preferredDarkColorTheme' in settings);
/** Gives a scene with the text that is expected in the theme of this run. */
const inTheme = (scene) => {
  const { text } = scene.expect;
  const expected = typeof text === 'string' ? text : text[kind];
  return { ...scene, expect: { ...scene.expect, text: expected } };
};

/** How long a scene may take to show its text, and how long an absent one is waited for. */
const SHOW_MS = 10_000;
const ABSENT_MS = 700;
/** Windows that share the scenes; each is a whole VS Code. */
const PAGES = 4;
/** Longer than an answer takes in a scene, so that one comes while a letter is put together. */
const COMPOSE_MS = 1_500;

const screens = path.join(
  OUT,
  ['screens', slug(theme), width].filter(Boolean).join('-'),
);

const { add: stopLater, stopAll } = createStops();

/**
 * Waits until every code lens in sight has its text, for VS Code makes the room of one a frame or two before.
 * @returns Whether one stayed empty, which would be a line with nothing in it to a user.
 */
const hasEmptyLens = async (page) => {
  const count = () =>
    page
      .locator('.codelens-decoration:visible')
      // VS Code writes a line between the lenses of one place, also when they are empty.
      .filter({ hasNotText: /[^\s|]/ })
      .count();
  return (await until(count, (empty) => empty === 0, SHOW_MS / 5)) > 0;
};

/** Waits until what fades in is there; what moves for ever is not waited for. */
const settle = (page) =>
  Promise.race([
    page.evaluate(() =>
      Promise.allSettled(
        document.getAnimations().map((animation) => animation.finished),
      ).then(() => undefined),
    ),
    pause(1000),
  ]);

/** How long the scroll through all rows takes. */
const SCROLL_MS = 10_000;

/** Runs in the page: scrolls evenly to the last row and gives the time between the frames. */
async function scrollToEnd(duration) {
  const scroller = document.querySelector('.rows');
  const length = scroller.scrollHeight - scroller.clientHeight;
  const frames = [];
  const nextFrame = () => new Promise((done) => requestAnimationFrame(done));
  const started = await nextFrame();
  for (let last = started; last - started < duration;) {
    const now = await nextFrame();
    frames.push(now - last);
    last = now;
    scroller.scrollTop = length * Math.min(1, (now - started) / duration);
  }
  const height = getComputedStyle(document.documentElement);
  const row = parseFloat(height.getPropertyValue('--row'));
  return { frames, rows: Math.round(scroller.scrollHeight / row) };
}

/** Presses a row and tells when it is somewhere else afterwards, away from the pointer. */
async function pressInPlace(frame, name) {
  const row = frame.locator('.row').getByText(name, { exact: true });
  const place = () => row.boundingBox();
  const before = await until(place, Boolean, SHOW_MS);
  await row.click({ timeout: SHOW_MS / 2 });
  await pause(100);
  const after = await until(place, Boolean, SHOW_MS);
  return before !== null && after !== null && Math.abs(after.y - before.y) < 1
    ? undefined
    : `"${name}" went from ${before?.y} to ${after?.y} when it was pressed`;
}

/** Has the made-up host tell something by itself. */
const tell = (frame, what) =>
  frame.evaluate(
    (detail) =>
      globalThis.dispatchEvent(
        Object.assign(new globalThis.Event('preview-tell'), { detail }),
      ),
    what,
  );

/** Has it tell something, and waits for all that the page asks because of it. */
async function tellFrom(frame, what) {
  await tell(frame, what);
  await pause(700);
}

/** The width of the side bar in a window before a scene set another one there. The scenes run in several windows at once. */
const usualWidths = new Map();

/** The size of a window before a scene gave it another one. */
const usualSizes = new Map();

/** Sets the width of the side bar by its edge, as a user does, and gives the one that it has then. */
async function setSideBar(page, wide) {
  const read = () => page.locator('.sidebar').first().boundingBox();
  const { height, width, x, y } = await read();
  usualWidths.set(page, usualWidths.get(page) ?? width);
  await page.mouse.move(x + width, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + wide, y + height / 2, { steps: 5 });
  await page.mouse.up();
  return (await read()).width;
}

/**
 * Does in the graph what a user would: presses what has a text or a name, with the right button when
 * the step begins with "menu of", drags one row over or above another, or presses a key.
 */
async function pressInGraph(page, steps, place = 'main#graph') {
  /**
   * Nothing hears a key once the focus fell to the page's body, or while it is on a button that was disabled; a
   * message may still be on its way.
   */
  const hasFocus = (frame) =>
    until(
      () =>
        frame.evaluate(
          () =>
            document.activeElement !== document.body &&
            !document.activeElement?.matches(':disabled'),
        ),
      Boolean,
      SHOW_MS / 10,
    );
  const frame = await until(
    () => findDrawnFrame(page, place),
    Boolean,
    SHOW_MS,
  );
  /** What has a text or a name, and can be pressed. */
  const targetOf = (name) =>
    frame
      .getByRole('button', { name, exact: true })
      .or(frame.getByRole('menuitem', { name, exact: true }))
      .or(frame.getByRole('menuitemcheckbox', { name, exact: true }))
      .or(frame.getByRole('checkbox', { name, exact: true }))
      .or(frame.getByRole('radio', { name, exact: true }))
      .or(frame.getByRole('textbox', { name, exact: true }))
      .or(frame.locator('.row').getByText(name, { exact: true }))
      .first();
  let last;
  /** Where the fields, buttons and entries of a menu stood that a step has named. */
  const places = new Map();
  for (const step of steps) {
    if (last !== undefined && !(await hasFocus(frame))) {
      return `the focus is lost after "${last}"`;
    }
    last = step.startsWith('scroll ') ? undefined : step;
    if (step.startsWith('key ')) {
      await page.keyboard.press(step.slice(4));
      continue;
    }
    const [, kept] = /^hold the key (.+)$/.exec(step) ?? [];
    if (kept !== undefined) {
      // The second one is a repetition, as the system sends them for as long as a key is held.
      await page.keyboard.down(kept);
      await page.keyboard.down(kept);
      await page.keyboard.up(kept);
      continue;
    }
    if (step.startsWith('type ')) {
      await page.keyboard.type(step.slice(5));
      continue;
    }
    const held = /^hold (.+) (over|above) (.+)$/.exec(step);
    if (held !== null) {
      // A row is written again when its pull request comes, and has no place for a moment.
      const [from, to] = await until(
        () =>
          Promise.all(
            [held[1], held[3]].map((text) =>
              frame
                .locator('.row')
                .getByText(text, { exact: true })
                .boundingBox(),
            ),
          ),
        (boxes) => boxes.every(Boolean),
        SHOW_MS,
      );
      if (from === null || to === null) {
        return `nothing to hold for "${step}"`;
      }
      const row = await frame.evaluate(() =>
        parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue('--row'),
        ),
      );
      const middle = (box) => box.y + box.height / 2;
      const end = middle(to) - (held[2] === 'above' ? row / 2 - 2 : 0);
      await page.mouse.move(from.x + 20, middle(from));
      await page.mouse.down();
      await page.mouse.move(from.x + 40, end, { steps: 5 });
      continue;
    }
    if (step === 'scroll to the end') {
      await frame.locator('.row').first().waitFor({ timeout: SHOW_MS });
      const { frames, rows } = await frame.evaluate(scrollToEnd, SCROLL_MS);
      const sorted = frames.toSorted((a, b) => a - b);
      const at = (part) => sorted[Math.floor((sorted.length - 1) * part)];
      console.log(
        `GRAPH_FRAMES rows=${rows} frames=${frames.length} medianMs=${at(0.5).toFixed(1)} p99Ms=${at(0.99).toFixed(1)} maxMs=${at(1).toFixed(1)} over33=${frames.filter((ms) => ms > 33).length} slowAt=${frames.flatMap((ms, frame) => (ms > 33 ? [Math.round((frame / frames.length) * 100)] : [])).join(',')}`,
      );
      continue;
    }
    const [, edge, way] = /^drag (.+) by (-?\d+)$/.exec(step) ?? [];
    if (edge !== undefined) {
      const grip = frame.getByRole('separator', { name: edge, exact: true });
      // It is another one for a moment when an answer is drawn.
      const box = await until(
        () => grip.boundingBox({ timeout: SHOW_MS }),
        Boolean,
        SHOW_MS,
      );
      const isLying =
        (await grip.getAttribute('aria-orientation')) === 'horizontal';
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      const by = Number(way);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + (isLying ? 0 : by), y + (isLying ? by : 0), {
        steps: 5,
      });
      await page.mouse.up();
      continue;
    }
    const [, isBusy, reset] =
      /^press twice (while the page is busy )?(.+)$/.exec(step) ?? [];
    if (reset !== undefined) {
      if (isBusy !== undefined) {
        await keepBusy(frame);
      }
      await frame
        .getByRole('separator', { name: reset, exact: true })
        .or(frame.getByRole('button', { name: reset }))
        .first()
        .dblclick({ timeout: SHOW_MS / 2 });
      continue;
    }
    const [, mostMs] = /^drawn within (\d+) ms$/.exec(step) ?? [];
    if (mostMs !== undefined) {
      await frame.locator('.row.file').first().waitFor({ timeout: SHOW_MS });
      // The least of several, since a machine that is busy with something else makes any of them longer.
      const drawn = await frame.locator('main').evaluate((main) => {
        const times = [Number(main.dataset.drawnMs)];
        for (let time = 0; time < 4; time++) {
          main.querySelector('[data-key="section Description"]')?.click();
          times.push(Number(main.dataset.drawnMs));
        }
        return Math.min(...times);
      });
      if (!(drawn <= Number(mostMs))) {
        return `a drawing took ${drawn} ms`;
      }
      last = undefined;
      continue;
    }
    const [, wide] = /^side bar of (\d+)$/.exec(step) ?? [];
    if (wide !== undefined) {
      const width = await setSideBar(page, Number(wide));
      if (Math.abs(width - Number(wide)) > 2) {
        return `the side bar is ${width} wide`;
      }
      last = undefined;
      continue;
    }
    if (step.startsWith('compose ')) {
      // As an editor of Korean does: the letter is there before it is done, and what is answered meanwhile waits.
      const session = await page.context().newCDPSession(page);
      const text = step.slice(8);
      const range = { selectionStart: text.length, selectionEnd: text.length };
      await session.send('Input.imeSetComposition', { text, ...range });
      await pause(COMPOSE_MS);
      await session.send('Input.insertText', { text });
      await session.detach();
      continue;
    }
    const [, unfinished] = /^press (.+) after a letter$/.exec(step) ?? [];
    if (unfinished !== undefined) {
      // The press ends the letter that is being put together, for which a drawing waits already.
      const session = await page.context().newCDPSession(page);
      const range = { selectionStart: 1, selectionEnd: 1 };
      await session.send('Input.imeSetComposition', { text: '한', ...range });
      await tellFrom(frame, 'again');
      const isHeard = await pressWhile(frame, targetOf(unfinished), () =>
        pause(COMPOSE_MS),
      );
      await session.detach();
      if (!isHeard) {
        return `the press of "${step}" was lost`;
      }
      continue;
    }
    if (step === 'the line of the branch lights up') {
      if ((await frame.locator('.branch.arrived').count()) === 0) {
        return 'the line of the branch has no light';
      }
      continue;
    }
    if (step === 'opened for a commit') {
      const of = await frame.evaluate(
        () => document.documentElement.dataset.openedOf,
      );
      if (!of) {
        return 'the file was not opened as one of the commit';
      }
      continue;
    }
    if (step === 'ticked for the commit in sight') {
      const { head, tickedFor } = await frame.evaluate(() => ({
        ...document.documentElement.dataset,
      }));
      if (tickedFor !== head) {
        return `the mark was for ${tickedFor}, and ${head} was in sight`;
      }
      continue;
    }
    if (step === 'drop') {
      await page.mouse.up();
      continue;
    }
    if (step.startsWith('wheel by ')) {
      await frame.locator('.rows').hover({ timeout: SHOW_MS });
      await page.mouse.wheel(0, Number(step.slice(9)));
      // The call does not wait until the list has been scrolled.
      await pause(300);
      continue;
    }
    const [, list, far, goesOn, during, pressing] =
      /^scroll (\S+) on by (\d+)( while|,) told (.+?)(, press (?:the box of )?a row that comes)?$/.exec(
        step,
      ) ?? [];
    if (during !== undefined) {
      // Before all of its rows have come a list is too short for that.
      const room = await until(
        () =>
          frame
            .locator(list)
            .evaluate((one) => one.scrollHeight - one.clientHeight),
        (most) => most >= Number(far),
        SHOW_MS,
      );
      if (room < Number(far)) {
        return `"${list}" can be scrolled by ${room} alone`;
      }
      const come = () => tell(frame, during);
      if (goesOn === ',') {
        const wrong = await scrollAndPress(
          ...[frame, list, Number(far), come],
          pressing && (pressing.includes('box') ? 'box' : 'row'),
        );
        if (wrong !== undefined) {
          return wrong;
        }
        continue;
      }
      const went = await scrollWhile(frame, list, Number(far), come);
      if (Math.abs(went - Number(far)) >= 1) {
        return `the list went ${went} instead of ${far} in one gesture`;
      }
      continue;
    }
    const [, barred, besides] =
      /^drag the bar of (\S+) while told (.+)$/.exec(step) ?? [];
    if (besides !== undefined) {
      await until(
        () =>
          frame
            .locator(barred)
            .evaluate((one) => one.scrollHeight - one.clientHeight),
        (most) => most > 0,
        SHOW_MS,
      );
      const wrong = await dragBarWhile(frame, barred, () =>
        tell(frame, besides),
      );
      if (wrong !== undefined) {
        return wrong;
      }
      last = undefined;
      continue;
    }
    const [, wideOne, aside, told] =
      /^scroll (.+) aside by (\d+), told (.+)$/.exec(step) ?? [];
    if (told !== undefined) {
      const wide = frame.locator(wideOne).first();
      await wide.waitFor({ timeout: SHOW_MS });
      await wide.evaluate((one, by) => (one.scrollLeft = by), Number(aside));
      await tellFrom(frame, told);
      const now = await wide.evaluate((one) => one.scrollLeft);
      if (now !== Number(aside)) {
        return `"${wideOne}" went from ${aside} to ${now} aside`;
      }
      continue;
    }
    const [, inner, high] = /^window of (\d+) by (\d+)$/.exec(step) ?? [];
    if (high !== undefined) {
      usualSizes.set(page, usualSizes.get(page) ?? page.viewportSize());
      await page.setViewportSize({
        width: Number(inner),
        height: Number(high),
      });
      await pause(300);
      last = undefined;
      continue;
    }
    const wrongList = await branchStep(frame, step, (what) =>
      tellFrom(frame, what),
    );
    if (wrongList !== false) {
      if (wrongList !== undefined) {
        return wrongList;
      }
      continue;
    }
    const [, beside] = /^beside the note (.+)$/.exec(step) ?? [];
    if (beside !== undefined) {
      const button = page
        .locator('.notification-list-item')
        .getByRole('button', { name: beside, exact: true });
      await button.click({ timeout: SHOW_MS });
      // The keys go to the page only once the host has brought it to the front.
      last = undefined;
      continue;
    }
    const [, isAsked, place] =
      /^(scroll the message to|the message is at) (\d+)$/.exec(step) ?? [];
    if (place !== undefined) {
      const at = await frame.locator('.details .piece').evaluate(
        (piece, to) => {
          piece.scrollTop = to ?? piece.scrollTop;
          return piece.scrollTop;
        },
        isAsked.startsWith('scroll') ? Number(place) : undefined,
      );
      if (at !== Number(place)) {
        return `the message is at ${at}`;
      }
      continue;
    }
    if (step.startsWith('scroll by ')) {
      await frame.locator('.row').first().waitFor({ timeout: SHOW_MS });
      const by = Number(step.slice(10));
      const went = await frame.locator('.rows').evaluate((rows, way) => {
        const before = rows.scrollTop;
        rows.scrollTop += way;
        return rows.scrollTop - before;
      }, by);
      if (went !== by) {
        return `the list went ${went} instead of ${by}`;
      }
      continue;
    }
    const [, wanted, whose] = /^focus (on|is) (.+)$/.exec(step) ?? [];
    if (whose !== undefined) {
      const named = frame
        .getByRole('button', { name: whose, exact: true })
        .or(frame.getByRole('listbox', { name: whose, exact: true }))
        .or(frame.getByRole('group', { name: whose, exact: true }));
      if (wanted === 'on') {
        await named.focus({ timeout: SHOW_MS / 2 }).catch(() => undefined);
      }
      const isThere = await until(
        () =>
          named
            .evaluate((one) => one === document.activeElement, undefined, {
              timeout: SHOW_MS / 2,
            })
            .catch(() => false),
        Boolean,
        // A page that is busy answers late, and has the focus where it was all the same.
        SHOW_MS / 2,
      );
      if (!isThere) {
        return `the focus is not on "${whose}"`;
      }
      continue;
    }
    if (step === 'the icons lose their font') {
      // As before it has come; the policy of the page lets no style be added, but one on an element.
      await frame.evaluate(() =>
        document.querySelectorAll('.codicon').forEach((one) => {
          one.style.fontFamily = 'none';
        }),
      );
      last = undefined;
      continue;
    }
    const [, field] = /^place of (.+)$/.exec(step) ?? [];
    if (field !== undefined) {
      // Before the first rows the bar has no names of the repository and of its branches yet.
      await frame.locator('.row').first().waitFor({ timeout: SHOW_MS });
      const found = frame
        .getByRole('textbox', { name: field, exact: true })
        .or(frame.getByRole('button', { name: field, exact: true }))
        .or(frame.getByRole('menuitem', { name: field, exact: true }));
      const box = await found.boundingBox({ timeout: SHOW_MS });
      const from = places.get(field) ?? box;
      places.set(field, from);
      const isThere =
        box !== null &&
        Math.abs(box.x - from.x) < 1 &&
        Math.abs(box.y - from.y) < 1;
      if (!isThere) {
        return `"${field}" went from ${JSON.stringify(from)} to ${JSON.stringify(box)}`;
      }
      last = undefined;
      continue;
    }
    const [, long] = /^title in (.+)$/.exec(step) ?? [];
    if (long !== undefined) {
      const seen = await frame
        .getByRole('textbox', { name: long, exact: true })
        .evaluate((one) => ({
          top: one.scrollTop,
          cursor: one.selectionEnd,
          lines: Math.floor(
            one.clientHeight /
              parseFloat(globalThis.getComputedStyle(one).lineHeight),
          ),
        }));
      if (seen.top !== 0 || seen.cursor !== 0 || seen.lines !== 10) {
        return `"${long}" is shown so: ${JSON.stringify(seen)}`;
      }
      continue;
    }
    const [, least] = /^(\d+) files in sight$/.exec(step) ?? [];
    if (least !== undefined) {
      const { covered, seen } = await frame.evaluate(() => {
        const list = document.querySelector('.details .files');
        const { bottom, top } = list.getBoundingClientRect();
        const middles = [...list.querySelectorAll('.letter')]
          .map((one) => ({ one, box: one.getBoundingClientRect() }))
          .filter(({ box }) => box.top >= top && box.bottom <= bottom);
        return {
          seen: middles.length,
          covered: middles.filter(
            ({ box, one }) =>
              document.elementFromPoint(
                box.x + box.width / 2,
                box.y + box.height / 2,
              ) !== one,
          ).length,
        };
      });
      if (covered > 0 || seen < Number(least)) {
        return `${seen} files are in sight, and something lies over ${covered}`;
      }
      continue;
    }
    const [, nothing] = /^unmoved by (.+)$/.exec(step) ?? [];
    if (nothing !== undefined) {
      const rows = frame.locator('.rows');
      // A scroll that is on its way ends when its place is set, even to the same. This browser does not glide, so
      // the setting itself is counted.
      await rows.evaluate((one) => {
        const { get, set } = Object.getOwnPropertyDescriptor(
          globalThis.Element.prototype,
          'scrollTop',
        );
        one.dataset.set = '0';
        Object.defineProperty(one, 'scrollTop', {
          configurable: true,
          get,
          set(top) {
            one.dataset.set = String(Number(one.dataset.set) + 1);
            set.call(one, top);
          },
        });
      });
      await tellFrom(frame, nothing);
      const times = await rows.evaluate((one) => {
        delete one.scrollTop;
        return one.dataset.set;
      });
      if (times !== '0') {
        return `the place of the list was set ${times} times by "${nothing}"`;
      }
      last = undefined;
      continue;
    }
    const heard = /^told (.+?)(?:, in place (.+))?$/.exec(step);
    if (heard !== null) {
      const [, what, name] = heard;
      const kept =
        name && frame.locator('.row').getByText(name, { exact: true });
      const topOf = async () => (kept ? (await kept.boundingBox())?.y : 0);
      const top = await until(topOf, (y) => y !== undefined, SHOW_MS);
      await tellFrom(frame, what);
      const now = await until(topOf, (y) => y !== undefined, SHOW_MS);
      if (top === undefined || now === undefined || Math.abs(now - top) >= 1) {
        return `"${name}" went from ${top} to ${now} at "${what}"`;
      }
      continue;
    }
    if (step.startsWith('in place ')) {
      const wrong = await pressInPlace(frame, step.slice(9));
      if (wrong !== undefined) {
        return wrong;
      }
      continue;
    }
    const [, space, pressed, news] =
      /^press (by Space )?(.+) while told (.+)$/.exec(step) ?? [];
    if (news !== undefined) {
      const isHeard = await pressWhile(
        frame,
        targetOf(pressed),
        () => tellFrom(frame, news),
        space !== undefined,
      );
      if (!isHeard) {
        return `the press of "${step}" was lost`;
      }
      continue;
    }
    const isMenu = step.startsWith('menu of ');
    const isAdded = step.startsWith('add ');
    const target = targetOf(
      isMenu ? step.slice(8) : isAdded ? step.slice(4) : step,
    );
    const isPressed = await target
      .click({
        ...{ button: isMenu ? 'right' : 'left', timeout: SHOW_MS / 2 },
        modifiers: isAdded ? ['ControlOrMeta'] : [],
      })
      .then(
        () => true,
        () => false,
      );
    if (!isPressed) {
      return `nothing to press is named "${step}"`;
    }
  }
  if (last !== undefined && !(await hasFocus(frame))) {
    return `the focus is lost after "${last}"`;
  }
  if (place !== 'main#graph') {
    // A press of `End` glides, and a picture of its way would show no place that anybody asked for.
    const tops = () =>
      frame.evaluate(() =>
        [...document.querySelectorAll('main *')]
          .map(({ scrollTop }) => scrollTop)
          .join(),
      );
    let before;
    await until(
      async () => {
        const isStill = before === (before = await tops());
        await pause(isStill ? 0 : 100);
        return isStill;
      },
      Boolean,
      SHOW_MS,
    );
    return undefined;
  }
  // The answer of a search is on its way after its last letter.
  await frame.locator('.bar').waitFor({ timeout: SHOW_MS });
  return until(
    () => readCrowdedBar(frame),
    (wrong) => wrong === undefined,
    500,
  );
}

/** Shows one scene by its title and gives what is wrong with it. */
async function checkScene(
  page,
  shown,
  { title, graph, review, line = 10, nextFile, pose, press, thenClick, expect },
) {
  const usualWidth = usualWidths.get(page);
  if (usualWidth !== undefined) {
    await setSideBar(page, usualWidth);
    usualWidths.delete(page);
  }
  const usualSize = usualSizes.get(page);
  if (usualSize !== undefined) {
    await page.setViewportSize(usualSize);
    usualSizes.delete(page);
  }
  if (!(await chooseScene(page, shown, title, SHOW_MS))) {
    return `was not shown, but ${JSON.stringify(shown.at(-1))}`;
  }
  const presses = graph?.presses ?? review?.presses;
  if (graph !== undefined || presses !== undefined) {
    const wrong = await pressInGraph(
      page,
      presses ?? [],
      graph ? 'main#graph' : 'main#review',
    );
    if (wrong !== undefined) {
      return wrong;
    }
  }
  const [, entry] = /^line menu: (.+)$/.exec(press ?? '') ?? [];
  const [, choice] = /^menu: (.*)$/.exec(press ?? '') ?? [];
  const [, tool] = /^item card: (.*)$/.exec(press ?? '') ?? [];
  const [, action, agreed] =
    /^editor button: (.*?)(?:, then (.*))?$/.exec(press ?? '') ?? [];
  const [, head] = /^view button: (.+)$/.exec(press ?? '') ?? [];
  const [, over] = /^column: (\d+)$/.exec(press ?? '') ?? [];
  const [, targets] = /^go to line: ([\d, ]+)$/.exec(press ?? '') ?? [];
  if (choice !== undefined) {
    const item = page.locator('.statusbar-item[id$="plumbline"]');
    await item.click({ timeout: SHOW_MS / 2 });
    const row = page
      .locator('.quick-input-list .monaco-list-row')
      .filter({ has: page.getByText(choice, { exact: true }) })
      .first();
    const isPressed =
      choice === '' ||
      (await row.click({ timeout: SHOW_MS / 2 }).then(
        () => true,
        () => false,
      ));
    if (!isPressed) {
      return `no entry ${choice} in the list of the status bar`;
    }
  } else if (action !== undefined) {
    const button = page
      .locator('.editor-actions')
      .getByRole('button', { name: action, exact: true });
    const isPressed = await button.click({ timeout: SHOW_MS / 2 }).then(
      () => true,
      () => false,
    );
    if (!isPressed) {
      return `no button ${action} at the top right of the editor`;
    }
    if (agreed !== undefined) {
      await page
        .locator('.notification-list-item')
        .getByRole('button', { name: agreed, exact: true })
        .click({ timeout: SHOW_MS });
    }
  } else if (head !== undefined) {
    await page
      .locator('.sidebar .composite.title')
      .getByRole('button', { name: head, exact: true })
      .click({ timeout: SHOW_MS / 2 });
  } else if (targets !== undefined) {
    // What the scene has before the jump comes a moment after it.
    await until(
      () => readAnchor(page, 'commit-column'),
      (all) => all !== '',
      SHOW_MS,
    );
    await pause(1000);
    await page.locator('.editor-instance .view-line').nth(20).click();
    for (const target of targets.split(', ')) {
      await page.keyboard.press('Control+g');
      await page.keyboard.type(target);
      await page.keyboard.press('Enter');
      await pause(1000);
    }
  } else if (over !== undefined) {
    const number = page
      .locator('.editor-instance .line-numbers')
      .filter({ hasText: new RegExp(`^${over}$`) });
    // The column comes a moment after the scene.
    await until(
      () => readAnchor(page, 'commit-column'),
      (all) => all !== '',
      SHOW_MS,
    );
    const box = await number.boundingBox({ timeout: SHOW_MS / 2 });
    const [x, y] = [box.x + box.width + 200, box.y + box.height / 2];
    await page.mouse.move(x, y, { steps: 5 });
    await page.mouse.move(x + 3, y);
  } else if (press === 'item card') {
    const picture = page.locator('.monaco-hover:visible .codicon-picture img');
    const isOpen = await until(
      async () => {
        await page.mouse.move(700, 700);
        await pause(500);
        await page.locator('.statusbar-item[id$="plumbline"]').hover();
        return picture
          .first()
          .waitFor({ state: 'visible', timeout: 2000 })
          .then(
            () => true,
            () => false,
          );
      },
      Boolean,
      SHOW_MS,
    );
    if (!isOpen) {
      return 'the card of the item was not shown';
    }
  } else if (tool !== undefined) {
    const item = page.locator('.statusbar-item[id$="plumbline"]');
    const card = page.locator('.monaco-hover:visible');
    const link = card
      .getByRole('link', { name: new RegExp(`(^|\\W)${tool}$`) })
      .first();
    // The card is made a moment after the text, and a tooltip that is open stays as it is.
    const box = await until(
      async () => {
        await page.mouse.move(700, 700);
        await pause(500);
        await item.hover();
        return link.boundingBox({ timeout: 2000 }).catch(() => null);
      },
      (found) => found !== null,
      SHOW_MS,
    );
    if (box === null) {
      return `no link ${tool} in ${JSON.stringify(await readAnchor(page, 'hover'))}`;
    }
    // As a hand moves it: over the edge of the card, on to the link.
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y, { steps: 25 });
    if (!(await card.isVisible())) {
      return 'the card closed while the pointer went to it';
    }
    await page.mouse.click(x, y);
  } else if (entry !== undefined) {
    // Another line than that of the cursor, since the menu says which line it is for.
    await page
      .locator('.editor-instance .line-numbers')
      .filter({ hasText: /^3$/ })
      .click({ button: 'right' });
    const item = page.getByRole('menuitem', { name: entry, exact: true });
    await item.waitFor({ timeout: SHOW_MS / 2 }).catch(() => undefined);
    const hasCome = await item.isVisible();
    // VS Code takes no press on a menu that has only just come.
    const isPressed = await until(
      async () => {
        await item.click({ timeout: 1000 }).catch(() => undefined);
        return !(await item.isVisible());
      },
      Boolean,
      SHOW_MS / 2,
    );
    if (!hasCome || !isPressed) {
      return `no entry ${entry} in the menu of a line's number`;
    }
  } else if (press !== undefined) {
    // The name of an icon's link starts with the letter that draws the icon.
    const [face, isDuring] = press.split(/( while its piece comes)$/);
    const name = new RegExp(`(^|\\W)${face}$`);
    const drawn =
      pose === 'side-bar'
        ? await until(() => findDrawnFrame(page), Boolean, SHOW_MS)
        : undefined;
    const bar = page.locator('.sidebar');
    const link = page
      .locator('.monaco-hover:visible')
      .getByRole('link', { name })
      .or(page.locator('.codelens-decoration a').filter({ hasText: press }))
      .or(bar.locator('.monaco-list-row').filter({ hasText: press }))
      .or(bar.getByRole('button', { name }))
      .first();
    const inPage = drawn
      ?.getByRole('button', { name })
      .or(drawn.getByRole('link', { name }))
      .first();
    // The head of the view is outside of the page, and the page may not have its content yet.
    const isInPage =
      inPage !== undefined &&
      (await until(() => inPage.count(), Boolean, SHOW_MS / 10)) > 0;
    const target = isInPage ? inPage : link;
    if (pose === 'changed-files') {
      // VS Code shows the buttons of a view's head only under the pointer.
      await bar
        .locator('.pane-header')
        .filter({ hasText: 'Changed Files' })
        .hover();
    }
    const isPressed = isDuring
      ? await pressWhile(drawn, target, () => showAgain(drawn))
      : await target.click({ timeout: SHOW_MS / 2 }).then(
          () => true,
          () => false,
        );
    const names = () => readAnchor(page, expect.anchor);
    if (!isPressed) {
      const all = await names();
      return all === ''
        ? `${expect.anchor} shows ""`
        : `no link ${press} in ${JSON.stringify(all)}`;
    }
    // Only a hover that is drawn again can show that it stays without the pointer.
    await until(names, (all) => all.includes(expect.text), SHOW_MS / 2);
    await page.mouse.move(700, 700, { steps: 10 });
    await pause(700);
  }
  if (thenClick !== undefined) {
    if (pose === 'side-bar') {
      await until(() => findDrawnFrame(page), Boolean, SHOW_MS);
    }
    await page
      .locator('.editor-instance .view-line')
      .filter({ hasText: thenClick })
      .click();
    // Long enough for the side bar to follow, when it does.
    await pause(700);
  }
  const { anchor, text, isAbsent = false } = expect;
  const read = () => readAnchor(page, anchor);
  if (isAbsent) {
    await until(read, (all) => text !== '' && all !== '', SHOW_MS / 5);
    await pause(ABSENT_MS);
    const all = await read();
    return (text === '' ? all === '' : all !== '' && !all.includes(text))
      ? undefined
      : `${anchor} shows ${JSON.stringify(all)}`;
  }
  const all = await until(read, (found) => found.includes(text), SHOW_MS);
  if (!all.includes(text)) {
    return `${anchor} shows ${JSON.stringify(all.slice(0, 500))}`;
  }
  const status = await readAnchor(page, 'status-bar');
  // The line is one of the first file.
  const hasLine = anchor === 'line-end' && nextFile === undefined;
  return !hasLine || status.includes(`Ln ${line},`)
    ? undefined
    : `the cursor is not on line ${line}`;
}

let failed = 0;
try {
  await buildPreview(CHECKED, { theme });
  const scenes = (await loadScenes())
    .filter(({ title }) => title.toLowerCase().includes(wanted.toLowerCase()))
    .filter(isShowable)
    .map(inTheme);
  fs.rmSync(screens, { recursive: true, force: true });
  fs.mkdirSync(screens, { recursive: true });
  const server = await startServer(CHECKED);
  stopLater(server.stop);
  for (const outside of ['package.json', '%2e%2e/%2e%2e/%2e%2e/package.json']) {
    const { status } = await fetch(`${server.address}/static/mount/${outside}`);
    if (status !== 404) {
      throw new Error(`the server gave ${outside} away (${status})`);
    }
  }
  const launch = async (more) => {
    const browser = await chromium.launch({ args: [OFFLINE], ...more });
    stopLater(() => browser.close());
    return browser;
  };
  const problems = [];
  const viewport = { width: Number(width) || 1440, height: 900 };
  const openPage = (browser) =>
    openPreview(browser, server.address, viewport, problems);
  /** Whether a scene drags a scroll bar, which the browser of all others does not show. */
  const needsBars = ([, { review }]) =>
    review?.presses?.some((step) => step.startsWith('drag the bar of '));
  const { barred = [], waiting = [] } = Object.groupBy(
    scenes.entries(),
    (one) => (needsBars(one) ? 'barred' : 'waiting'),
  );
  /** Takes the next scene until none is left. */
  const work = async (browser, waiting) => {
    const { page, shown } = await openPage(browser);
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [at, scene] = next;
      forgetOpened(page);
      const wrong = await checkScene(page, shown, scene);
      await settle(page);
      const tidiness = await readTidiness(page);
      const targets = await readTargets(page);
      const contrasts = await readContrast(page);
      const weak = contrasts
        .filter(({ isEnough }) => !isEnough)
        .map(({ what, ratio }) => `${what} ${ratio.toFixed(2)}`);
      // The last wait before the picture, which would else show the room alone.
      const isLensEmpty = await hasEmptyLens(page);
      const [emptyIcon] = await readEmptyIcons(page);
      const [crookedIcon] = await readCrookedIcons(page);
      const { anchor, text } = scene.expect;
      const isGone =
        targets === undefined && anchor.startsWith('hover') && text !== '';
      const problem =
        wrong ??
        (isGone ? 'the hover closed before it was checked' : undefined) ??
        (isLensEmpty ? 'a code lens has no text' : undefined) ??
        targets?.[0] ??
        (await readDrawnTargets(page))[0] ??
        (emptyIcon && `nothing is drawn for "${emptyIcon}"`) ??
        crookedIcon ??
        (weak.length > 0
          ? `weak contrast: ${weak.join(', ')}`
          : scene.expect.isTidy && tidiness?.wrong.length > 0
            ? `untidy: ${tidiness.wrong.join(', ')}`
            : undefined);
      const name = `${String(at + 1).padStart(2, '0')}-${slug(scene.title)}`;
      await page.screenshot({ path: path.join(screens, `${name}.png`) });
      if (contrasts.length > 0) {
        fs.writeFileSync(
          path.join(screens, `${name}.contrast.json`),
          JSON.stringify(contrasts, null, 2),
        );
      }
      if (tidiness !== undefined) {
        fs.writeFileSync(
          path.join(screens, `${name}.size.json`),
          JSON.stringify(tidiness, null, 2),
        );
      }
      failed += problem === undefined ? 0 : 1;
      console.log(
        `${problem === undefined ? 'ok  ' : 'FAIL'} ${scene.title}${problem === undefined ? '' : `: ${problem}`}`,
      );
    }
  };
  const browser = await launch();
  await Promise.all(
    Array.from({ length: Math.min(PAGES, waiting.length) }, () =>
      work(browser, waiting),
    ),
  );
  if (barred.length > 0) {
    await work(
      await launch({ ignoreDefaultArgs: ['--hide-scrollbars'] }),
      barred,
    );
  }
  if (wanted === '') {
    // The marks that only `preview` leaves; no page of the scenes above saw one.
    writeBuildMark(CHECKED, 1);
    const { page, shown } = await openPage(browser);
    const before = shown.length;
    writeBuildMark(CHECKED, 2);
    await page.getByText('New build. Reload').click({ timeout: SHOW_MS });
    const isBack = await until(
      async () =>
        shown.length > before && shown.at(-1) === shown.at(before - 1),
      Boolean,
      60_000,
    );
    failed += isBack ? 0 : 1;
    console.log(`${isBack ? 'ok  ' : 'FAIL'} A new build is offered`);
  }
  if (scenes.length === 0 || problems.length > 0) {
    throw new Error(problems.join('\n') || `no scene has "${wanted}"`);
  }
  console.log(`Pictures: ${screens}`);
} catch (error) {
  failed += 1;
  console.error(error.message);
} finally {
  await stopAll();
}
console.log(
  failed === 0 ? 'PREVIEW_CHECK_OK' : `PREVIEW_CHECK_FAILED ${failed}`,
);
process.exitCode = failed === 0 ? 0 : 1;
