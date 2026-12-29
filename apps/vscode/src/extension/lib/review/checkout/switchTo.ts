import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type {
  CheckoutEnd,
  GraphActions,
} from '#vscode/extension/types/checkout';
import { runPreviewed } from './runPreviewed';

/**
 * Switches to a local branch.
 * @returns `done` also when it is checked out already, and the reason `not-found` when there is none of that name.
 */
export async function switchTo(
  actions: GraphActions,
  wt: RepoWorktree,
  branch: string,
  signal: AbortSignal,
): Promise<CheckoutEnd> {
  return runPreviewed(
    await actions.preview(wt, 'switch-branch', { branch }),
    (preview) => actions.run(preview, {}),
    signal,
  );
}
