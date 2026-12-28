import { setTimeout as pause } from 'node:timers/promises';
import { startScroll } from './startScroll.mjs';

/** From the beginning of the scroll to what comes, and from there to the press. The scroll goes on after both. */
const COME_MS = 300;
const PRESS_MS = 1000;

/**
 * Scrolls a list of files and has something come meanwhile, once. Then it may press a file whose row was drawn since, because it
 * is near those in sight.
 *
 * @param list - The selector of what scrolls.
 * @param come - Has it come.
 * @param pressed - What is pressed of that file: its `box` or its `row`; nothing when it is missing.
 * @returns What is wrong with that file, if anything.
 */
export async function scrollAndPress(frame, list, by, come, pressed) {
  const scroller = frame.locator(list);
  const { over } = await startScroll(frame, list, by);
  await pause(COME_MS);
  await scroller.evaluate((one) =>
    one.querySelectorAll('.row').forEach((row) => (row.dataset.before = '')),
  );
  await come();
  await pause(PRESS_MS);
  const wrong =
    pressed &&
    (await scroller.evaluate((one, what) => {
      const rows = [...one.querySelectorAll('.row')];
      const isNew = ({ dataset }) => !('before' in dataset);
      const boxOf = (row) => row?.querySelector('.box') ?? null;
      const hadBoxes = boxOf(rows.find((row) => !isNew(row))) !== null;
      const others = rows.filter((row) => (boxOf(row) !== null) !== hadBoxes);
      if (others.length > 0) {
        return `${others.length} rows have come that differ in their box`;
      }
      const row = rows.find((each) => isNew(each) && each.matches('.file'));
      const target = what === 'box' ? boxOf(row) : row;
      target?.click();
      return target ? undefined : `no ${what} has come`;
    }, pressed));
  await over;
  return wrong;
}
