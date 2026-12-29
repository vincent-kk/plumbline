import { pause, until } from '#vscode/__tests__/extension/windowHelpers';
import type { ToHost } from '#vscode/features/pull-request/host';
import type { Feature } from '../feature';
import { openInPlan } from '../openInPlan';
import { run } from '../run';

const press = (message: ToHost) => run('plumbline.test.pressReview', message);
const PULLS = 2;
const FILES = 3;

/** Goes through some pull requests: their files, some comparisons, a filter and a tick that is taken back. */
export const reviewPulls: Feature = async (plan, round) => {
  // The list is that of the repository of the file that was in front.
  await openInPlan(plan, round);
  await run('plumbline.reviewer.focus');
  await press({ kind: 'list', whose: 'all', state: 'open' });
  await until('the list of pull requests', ({ review }) =>
    (review.list?.list.rows.length ?? 0) > 0 ? true : undefined,
  );
  for (let turn = 0; turn < PULLS; turn++) {
    const pull = plan.pulls[(round * PULLS + turn) % plan.pulls.length];
    if (pull === undefined) {
      return;
    }
    const { number } = pull;
    await press({ kind: 'preview', number });
    await press({ kind: 'start', number });
    const files = await until(
      `the files of ${number}`,
      ({ review }) =>
        review.pull?.pull.about.number === number &&
        (review.files?.files.length ?? 0) > 0
          ? review.files
          : undefined,
      60_000,
    );
    for (const { path } of files?.files.slice(0, FILES) ?? []) {
      await press({ kind: 'open', of: '', path });
      const paths = [path];
      await press({ kind: 'tick', head: pull.head, paths, isViewed: true });
      await press({ kind: 'tick', head: pull.head, paths, isViewed: false });
      await pause(200);
    }
    await press({ kind: 'hide', name: 'Hide docs', isOn: true });
    await press({ kind: 'hide', name: 'Hide docs', isOn: false });
    await press({ kind: 'back' });
  }
  await run('workbench.action.closeAllEditors');
};
