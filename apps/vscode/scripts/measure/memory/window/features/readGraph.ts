import { pause } from '#vscode/__tests__/extension/windowHelpers';
import { evaluateInPages } from '#vscode/__tests__/extension/evaluateInPages';
import type { Feature } from '../feature';
import { openInPlan } from '../openInPlan';
import { run } from '../run';

const LIMIT_MS = 60_000;
const STEPS = 12;
const PICKED = 3;

/** Waits until the list of the graph is as high as it was a moment ago, so that all rows are there. */
async function wholeList(port: number): Promise<void> {
  let before = 0;
  for (let waited = 0; waited < LIMIT_MS; waited += 400) {
    const heights = await evaluateInPages(
      port,
      `page?.querySelector('.rows .row') ? page.querySelector('.rows').scrollHeight : 0`,
    );
    const height = Math.max(0, ...heights.map((one) => Number(one ?? 0)));
    if (height > 0 && height === before) {
      return;
    }
    before = height;
    await pause(400);
  }
  throw new Error('the graph did not come to its end');
}

/** Opens the graph, goes to its end, opens some commits on the way back, and closes it. */
export const readGraph: Feature = async (plan, round) => {
  // The graph begins with the repository of the file that was in front.
  await openInPlan(plan, round);
  await run('plumbline.graph.open');
  const { pagePort } = plan;
  await wholeList(pagePort);
  const scroll = (part: number) =>
    evaluateInPages(
      pagePort,
      `(() => { const rows = page?.querySelector('.rows'); if (rows) rows.scrollTop = ${part} * rows.scrollHeight; })()`,
    );
  for (let step = 1; step <= STEPS; step++) {
    await scroll(step / STEPS);
    await pause(120);
  }
  for (let pick = PICKED; pick > 0; pick--) {
    await scroll(pick / (PICKED + 1));
    await pause(250);
    await evaluateInPages(
      pagePort,
      `(() => { const all = page?.querySelectorAll('.rows .row') ?? []; const row = all[Math.floor(all.length / 2)];
        for (const kind of ['mousedown', 'mouseup', 'click']) {
          row?.dispatchEvent(new page.defaultView.MouseEvent(kind, { bubbles: true, button: 0 }));
        } })()`,
    );
    await pause(500);
  }
  await run('workbench.action.closeAllEditors');
};
