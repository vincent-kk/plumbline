import type { CheckedOut, RepoWorktree } from '@plumbline/core/tools/repo';
import type {
  CheckoutEnd,
  GraphActions,
} from '#vscode/extension/types/checkout';
import { runPreviewed } from './runPreviewed';
import { switchTo } from './switchTo';

/** Checks out what was before: a branch as it is by now, or a commit. */
export async function goBack(
  actions: GraphActions,
  wt: RepoWorktree,
  to: CheckedOut,
  signal: AbortSignal,
): Promise<CheckoutEnd> {
  if (to.kind === 'branch') {
    return switchTo(actions, wt, to.name, signal);
  }
  return runPreviewed(
    await actions.preview(wt, 'check-out-commit', { commit: to.id }),
    (preview) => actions.run(preview, {}),
    signal,
  );
}
