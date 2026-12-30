import type * as vscode from 'vscode';
import { GIT_SUBCOMMAND } from '@plumbline/tools/git';
import {
  listBehindEnd,
  readCheckedOut,
  type RepoWorktree,
} from '@plumbline/tools/repo';
import type { Checkout, CheckoutDeps } from '../../types/checkout';
import { goBack } from './checkout/goBack';
import { goToPull } from './checkout/goToPull';

type PlaceBefore = ReturnType<Checkout['before']>;

/** Before the git folder of a worktree, in what VS Code keeps for the workspace. */
const PLACE_KEY = 'plumbline.review.placeBefore ';
const keyOf = ({ gitDir }: RepoWorktree) => `${PLACE_KEY}${gitDir}`;

/**
 * Creates what the reviewer checks branches out with, from the operations of the graph.
 * @param memory - Keeps the way back of each worktree, for this workspace.
 */
export function createCheckout(
  deps: CheckoutDeps,
  memory: Pick<vscode.Memento, 'get' | 'update'>,
): Checkout {
  const { actions, gate, runner } = deps;
  return {
    read: (wt, signal) => readCheckedOut(runner, wt, signal),
    has: async (wt, commit) => {
      const args = [GIT_SUBCOMMAND.mergeBase, '--is-ancestor', commit, 'HEAD'];
      if ((await runner.run(wt, args)).ok) {
        return true;
      }
      const of = { commits: [commit], base: ['HEAD'] };
      const behind = await listBehindEnd(runner, wt, of);
      return behind.ok && behind.value.length > 0 ? undefined : false;
    },
    watch: (wt, changed) =>
      gate.watch(wt, ({ gone, head, refs }) => {
        if (gone || head || refs) {
          changed();
        }
      }),
    go: (wt, target, signal) =>
      target.kind === 'back'
        ? goBack(actions, wt, target.to, signal)
        : goToPull(deps, wt, target, signal),
    before: (wt) => memory.get<PlaceBefore>(keyOf(wt)),
    keepBefore: (wt, place) => {
      // Within the window it is known at once, and one that cannot be written ends with it.
      memory.update(keyOf(wt), place).then(undefined, () => undefined);
    },
  };
}
