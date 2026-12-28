/* global MessageEvent, KeyboardEvent, performance, requestAnimationFrame -- it runs in a page */
// The measured page of the reviewer and what is done in it. measureReviewPage.mjs bundles it, puts the page of the
// measured checkout in the place of `measured:page`, and calls `globalThis.measured`.
import { startReviewPage } from 'measured:page';

const NOW = 1_800_000_000;
/** So many files GitHub tells of in one answer. */
const IN_ANSWER = 100;
const FILTERS = ['Hide tests', 'Hide docs', 'Hide comment-only changes'];

const nextFrame = () => new Promise((done) => requestAnimationFrame(done));
/** Ends once what was drawn is seen: a task after the frame comes when that frame is painted. */
const seen = async () => {
  await nextFrame();
  await new Promise((done) => setTimeout(done));
};
const take = (data) =>
  globalThis.dispatchEvent(new MessageEvent('message', { data }));
const find = (selector) => {
  const found = document.querySelector(selector);
  if (found === null) {
    throw new Error(`nothing is ${selector}`);
  }
  return found;
};
const press = (selector) => () => find(selector).click();
const pressKey = (key) => () =>
  document.activeElement.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
/** The first row in sight that is not picked, so that a press on it changes something. */
const inSight = (kind) => {
  const { bottom, top } = find(
    kind === 'commit' ? '.commits' : '.files',
  ).getBoundingClientRect();
  const row = [...document.querySelectorAll(`.row.${kind}`)].find((one) => {
    const box = one.getBoundingClientRect();
    return box.top >= top && box.bottom <= bottom && !one.matches('.picked');
  });
  if (row === undefined) {
    throw new Error(`no ${kind} is in sight`);
  }
  return row;
};

/** Does something and tells how long its script took and how long it was until it is seen. */
async function time(name, act) {
  await seen();
  const from = performance.now();
  act();
  const script = performance.now() - from;
  await seen();
  return { name, script, seen: performance.now() - from };
}

globalThis.measured = {
  /** Begins a review of the pull request, and does in it what a user and GitHub do. */
  async use({ body, commits, files }) {
    let kept;
    globalThis.acquireVsCodeApi = () => ({
      postMessage: () => undefined,
      getState: () => kept,
      setState: (next) => (kept = next),
    });
    startReviewPage(() => NOW);
    const about = {
      ...{ id: 'PR_1', number: 1, title: 'Measure every house anew' },
      ...{ author: 'ann', updatedAt: NOW - 600, state: 'open', unsent: 0 },
      ...{ branch: 'houses', base: 'main', isMine: false },
      ...{ files: files.length, additions: 9000, deletions: 4000 },
      ...{ commits: commits.length, bodyHtml: body, missing: [] },
    };
    const pull = { about, commits, told: [], of: '' };
    const tellPull = () =>
      take({
        kind: 'pull',
        pull: { ...pull, isRenewing: false, isBehind: false },
      });
    const filters = (on) =>
      FILTERS.map((name, at) => ({ name, isOn: on && at === 0, hidden: 0 }));
    const tests = files.flatMap(({ path }, at) =>
      path.includes('.test.') ? [at] : [],
    );
    /** What the host tells after so many answers of GitHub. Each message has objects of its own, as one from a host. */
    const answer = (count, more = {}) => ({
      ...{ kind: 'files', of: '', head: 'a'.repeat(40), hidden: [] },
      filters: filters(false),
      files: files.map((one, at) => ({
        ...one,
        viewed: at < count * IN_ANSWER ? 'unviewed' : 'unknown',
      })),
      ...more,
    });
    take({ kind: 'files-view', filesView: { isList: false, isCompact: true } });
    const times = [await time('the pull request without files', tellPull)];
    take({ kind: 'draft', turn: 1, verdict: 'comment', message: '' });
    for (let count = 0; count <= 5; count += 1) {
      const next = answer(count);
      const name = count === 0 ? 'the files' : `answer ${count} of GitHub`;
      times.push(await time(name, () => take(next)));
    }
    const all = answer(Infinity);
    const hidden = answer(Infinity, { hidden: tests, filters: filters(true) });
    const ticks = { [files.at(-1).path]: true };
    const one = files.slice(0, 40);
    for (const [name, act] of [
      ['the last answer of GitHub', () => take(all)],
      ['a tick', () => inSight('file').querySelector('.box').click()],
      ['what waits', () => take({ kind: 'unsent', ticks, comments: {} })],
      [
        'a tick of a folder',
        () => inSight('folder').querySelector('.box').click(),
      ],
      ['a press on a file', () => inSight('file').click()],
      ['a folder is folded', () => inSight('folder').click()],
      ['a folder is unfolded', () => inSight('folder').click()],
      ['tests are hidden', () => take(hidden)],
      ['tests are shown', () => take(all)],
      ['viewed files are hidden', press('[data-key="hide viewed"]')],
      ['viewed files are shown', press('[data-key="hide viewed"]')],
      ['the description is folded', press('[data-key="section Description"]')],
      [
        'the description is unfolded',
        press('[data-key="section Description"]'),
      ],
      ['the form is opened', press('[data-key="finish"]')],
      ['a verdict is chosen', press('[data-key="verdict approve"]')],
      ['the form is closed', press('[data-key="cancel"]')],
      ['a commit is picked', () => inSight('commit').click()],
      [
        'its files come',
        () => take(answer(0, { of: commits.at(-1).id, files: one })),
      ],
      ['back to all changes', press('[data-key="commit "]')],
      [
        'a list without folders',
        () =>
          take({
            kind: 'files-view',
            filesView: { isList: true, isCompact: true },
          }),
      ],
      [
        'the folders again',
        () =>
          take({
            kind: 'files-view',
            filesView: { isList: false, isCompact: true },
          }),
      ],
    ]) {
      times.push(await time(name, act));
    }
    inSight('file').focus();
    for (const key of ['ArrowDown', 'End', 'ArrowUp', 'ArrowLeft', 'Home']) {
      times.push(await time(`the key ${key}`, pressKey(key)));
    }
    return { times, elements: document.querySelectorAll('*').length };
  },
  /** Scrolls a list evenly and gives the time between the frames, and how many of them had a place without a row. */
  async scroll({ list, pixelsPerSecond, seconds }) {
    const scroller = find(list);
    scroller.scrollTop = 0;
    await seen();
    const { bottom, left, top } = scroller.getBoundingClientRect();
    const middle = [left + 40, (top + bottom) / 2];
    const frames = [];
    let empty = 0;
    const began = await nextFrame();
    for (let last = began; last - began < seconds * 1000;) {
      const now = await nextFrame();
      frames.push(now - last);
      scroller.scrollTop += ((now - last) / 1000) * pixelsPerSecond;
      // Asked in a task of its own: what the page draws for a scroll is drawn before the frame.
      await new Promise((done) => setTimeout(done));
      empty += document.elementFromPoint(...middle)?.closest('.row') ? 0 : 1;
      last = now;
    }
    return { frames, empty, top: scroller.scrollTop };
  },
};
