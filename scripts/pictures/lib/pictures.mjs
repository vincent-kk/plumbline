import { findDrawnFrame } from '../../preview/lib/check/findDrawnFrame.mjs';
import { until } from '../../preview/lib/until.mjs';

/** How long anything that is waited for may take. */
export const WAIT_MS = 10_000;

/** Waits until the lenses above the functions tell of this pull request, which comes last. */
const waitForLens = (page, pull) =>
  page
    .locator('.codelens-decoration')
    .filter({ hasText: `PR #${pull}` })
    .first()
    .waitFor({ timeout: WAIT_MS });

/** The page of the graph or of the reviewer, once it is drawn. */
async function drawnPage(page, place) {
  const frame = await until(
    () => findDrawnFrame(page, place),
    Boolean,
    WAIT_MS,
  );
  if (frame === undefined) {
    throw new Error(`"${place}" was not drawn`);
  }
  return frame;
}

const pressRow = (frame, name) =>
  frame
    .locator('.row')
    .getByText(name, { exact: true })
    .first()
    .click({ timeout: WAIT_MS });

/** Closes the side bar, where a picture is of the editor alone. */
async function closeSideBar(page) {
  const bar = page.locator('.sidebar').first();
  if (await bar.isVisible()) {
    await page.keyboard.press('ControlOrMeta+b');
    await bar.waitFor({ state: 'hidden', timeout: WAIT_MS });
  }
}

/** Drags the edge between two parts of the window, and takes the pointer away, since it lights the edge up. */
async function drag(page, [x, y], [toX, toY]) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(toX, toY, { steps: 5 });
  await page.mouse.up();
  await page.mouse.move(0, 0);
}

async function setSideBar(page, wide) {
  const { height, width, x, y } = await page
    .locator('.sidebar')
    .first()
    .boundingBox({ timeout: WAIT_MS });
  const middle = y + height / 2;
  await drag(page, [x + width, middle], [x + wide, middle]);
}

/** Moves the head of a view in the side bar down, which gives room to the views above it. */
async function moveDown(page, view, by) {
  const { width, x, y } = await page
    .locator('.sidebar .pane-header')
    .filter({ hasText: view })
    .boundingBox({ timeout: WAIT_MS });
  const middle = x + width / 2;
  await drag(page, [middle, y], [middle, y + by]);
}

/**
 * The pictures in the order of the page, by the names of their files. Each has a scene of
 * `scripts/preview/app/scenes/pictureScenes.ts`, how high the window is, which for a file
 * is enough for all of its lines, and what is pressed before it is drawn.
 */
export const DRAWN = {
  overview: {
    scene: 'Picture: a line, its commit and its history',
    height: 670,
    press: async (page) => {
      await setSideBar(page, 295);
      await moveDown(page, 'File History', 130);
      await moveDown(page, 'Line History', 20);
      await waitForLens(page, 42);
    },
  },
  line: {
    scene: 'Picture: a line and its hover',
    height: 500,
    press: async (page) => {
      await closeSideBar(page);
      await waitForLens(page, 34);
      const end = await page
        .locator('.editor-instance .view-line')
        .filter({ hasText: 'const offset' })
        .locator('> span > span')
        .last()
        .boundingBox();
      await page.mouse.move(end.x + 90, end.y + end.height / 2, { steps: 5 });
      await page
        .locator('.monaco-hover:visible')
        .getByRole('link', { name: /Show in Graph$/ })
        .waitFor({ timeout: WAIT_MS });
    },
  },
  heatmap: {
    scene: 'Picture: a file that grew over years',
    height: 650,
    press: async (page) => {
      await closeSideBar(page);
      await waitForLens(page, 42);
    },
  },
  graph: {
    scene: 'Picture: branches at work',
    height: 640,
    press: async (page) => {
      const graph = await drawnPage(page, 'main#graph');
      await pressRow(graph, 'Find the hinges of an open door');
      await graph.locator('.details .files').waitFor({ timeout: WAIT_MS });
      await page.mouse.move(0, 0);
    },
  },
  review: {
    scene: 'Picture: a pull request is reviewed',
    height: 696,
    press: async (page) => {
      await setSideBar(page, 370);
      const review = await drawnPage(page, 'main#review');
      // The files are below these.
      for (const name of [/^Description/, /^Commits/]) {
        await review
          .getByRole('button', { name })
          .first()
          .click({ timeout: WAIT_MS });
      }
      await page.mouse.move(0, 0);
    },
  },
};
