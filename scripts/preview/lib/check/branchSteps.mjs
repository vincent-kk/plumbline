import { setTimeout as pause } from 'node:timers/promises';
import { pressWhile } from './pressWhile.mjs';
import { readBranchList } from './readBranchList.mjs';

/** Tells which lines of the list are at another place than before, among those that are there still. */
const movedOf = (before, after) =>
  after.lines
    .filter(({ id, top }) =>
      before.lines.some((one) => one.id === id && Math.abs(one.top - top) >= 1),
    )
    .map(({ name }) => name)
    .join(', ');

/**
 * Does a step that is about the list of branches below its button, and tells what is wrong then.
 * @param tell - Has the host tell something, and waits for what comes of it.
 * @returns Nothing when all is well, and `false` when the step is about something else.
 */
export async function branchStep(frame, step, tell) {
  const optionOf = (name) =>
    frame
      .getByRole('option', { name, exact: true })
      .and(frame.locator('.choice'));
  const [, chosen, news] =
    /^choose (.+?)(?: while told (.+))?$/.exec(step) ?? [];
  if (chosen !== undefined) {
    // The press would scroll the list to it, which moves every line.
    await optionOf(chosen).scrollIntoViewIfNeeded({ timeout: 5000 });
    const before = await readBranchList(frame);
    let changed = '';
    if (news === undefined) {
      await optionOf(chosen).click({ timeout: 5000 });
    } else {
      const isHeard = await pressWhile(frame, optionOf(chosen), async () => {
        await tell(news);
        const { text } = await readBranchList(frame);
        changed = text === before.text ? '' : text;
      });
      if (!isHeard || changed !== '') {
        return isHeard
          ? `the list became "${changed}" while it was pressed`
          : `the press of "${step}" was lost`;
      }
    }
    await pause(150);
    const moved =
      news === undefined && movedOf(before, await readBranchList(frame));
    return moved ? `"${step}" moved ${moved}` : undefined;
  }
  const [, pointed, isSeen] =
    /^point at (.+?)( and see it stand out)?$/.exec(step) ?? [];
  if (pointed !== undefined) {
    const one = optionOf(pointed);
    await one.scrollIntoViewIfNeeded({ timeout: 5000 });
    /** What sets it apart from another line: its background, and an outline that has a color. */
    const lookOf = () =>
      one.evaluate((line) => {
        const { backgroundColor, outlineColor, outlineStyle } =
          globalThis.getComputedStyle(line);
        const isDrawn = outlineStyle !== 'none' && !/, 0\)$/.test(outlineColor);
        return `${backgroundColor} ${isDrawn ? outlineColor : ''}`;
      });
    const before = await lookOf();
    await one.hover();
    return isSeen && before === (await lookOf())
      ? `"${pointed}" looks as before under the pointer`
      : undefined;
  }
  const [, wanted] = /^the list is (.+)$/.exec(step) ?? [];
  if (wanted === 'in the window') {
    const { isInside } = await readBranchList(frame);
    return isInside ? undefined : 'a part of the list is outside of the window';
  }
  if (wanted !== undefined) {
    const { text } = await readBranchList(frame);
    return text.startsWith(wanted) ? undefined : `the list is "${text}"`;
  }
  const [, what, staying] =
    /^told (.+?), (.+) stays in the list$/.exec(step) ?? [];
  if (staying !== undefined) {
    const topOf = () =>
      optionOf(staying).evaluate((one) => one.getBoundingClientRect().top);
    const before = await topOf();
    await tell(what);
    const after = await topOf();
    return Math.abs(after - before) < 1
      ? undefined
      : `"${staying}" went from ${before} to ${after} at "${what}"`;
  }
  const [, mostMs] =
    /^the list opens and is searched within (\d+) ms$/.exec(step) ?? [];
  if (mostMs !== undefined) {
    // The least of several, since a machine that is busy with something else makes any of them longer.
    const took = await frame.evaluate(() => {
      const button = document.querySelector('.bar [aria-haspopup=dialog]');
      const times = [0, 1, 2, 3].map(() => {
        const from = globalThis.performance.now();
        button.click();
        const field = document.querySelector('.branches input');
        field.value = 'tools';
        field.dispatchEvent(new globalThis.Event('input'));
        field.getBoundingClientRect();
        const ms = globalThis.performance.now() - from;
        button.click();
        return ms;
      });
      return Math.min(...times);
    });
    return took <= Number(mostMs) ? undefined : `that took ${took} ms`;
  }
  return false;
}
