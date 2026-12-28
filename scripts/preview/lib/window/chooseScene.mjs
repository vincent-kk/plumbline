import { until } from '../until.mjs';

/**
 * Chooses a scene by its title in the list of all scenes.
 * @param shown - The titles that `openPreview` hears.
 * @param ms - How long each step may take.
 * @returns Whether it is shown.
 */
export async function chooseScene(page, shown, title, ms) {
  const before = shown.length;
  // A scene can leave a list of its own open, in the place the list of scenes comes to.
  const list = page.locator('.quick-input-widget');
  const input = list.getByPlaceholder('Choose any scene of the checks');
  const row = page
    .locator('.quick-input-list .monaco-list-row')
    .filter({ has: page.getByText(title, { exact: true }) })
    .first();
  await until(
    async () => {
      const isOpen = await list.isVisible();
      await (isOpen ? page.keyboard.press('Escape') : undefined);
      return !isOpen;
    },
    Boolean,
    ms,
  );
  // A key pressed while VS Code still opens the last scene can get lost, so it is pressed again.
  await until(
    async () => {
      await page.keyboard.press('Escape');
      await page.keyboard.press('Control+Alt+a');
      await input.waitFor({ timeout: 1000 }).catch(() => undefined);
      return input.isVisible();
    },
    Boolean,
    ms,
  );
  await input.fill(title);
  // A scene can end while it holds a row.
  await page.mouse.up();
  // The pointer goes first: a hover that opens under it closes when it leaves.
  await page.mouse.move(0, 0);
  // The list may draw its rows anew or empty its field at any time, and a click is lost then.
  return until(
    async () => {
      if (await row.isVisible()) {
        await row.dispatchEvent('click', {}, { timeout: 1000 }).catch(() => {});
      } else if (await input.isVisible()) {
        await input.fill(title, { timeout: 1000 }).catch(() => {});
      }
      return shown.slice(before).includes(title);
    },
    Boolean,
    ms,
  );
}
