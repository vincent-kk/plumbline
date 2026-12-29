import { bringHead } from '@plumbline/core/features/pull-request/diff';
import {
  readCheckedOut,
  remoteBranch,
  resolveCommit,
  type CheckedOut,
  type RepoWorktree,
} from '@plumbline/core/tools/repo';
import type {
  CheckoutDeps,
  CheckoutEnd,
  CheckoutTarget,
} from '#vscode/extension/types/checkout';
import { CANCELLED } from './cancelled';
import { checkOutAt } from './checkOutAt';
import { isOfOtherRemote } from './isOfOtherRemote';
import { isTracked } from './isTracked';
import { runPreviewed } from './runPreviewed';
import { whileHeld } from './whileHeld';

type PullTarget = Exclude<CheckoutTarget, { kind: 'back' }>;

/** Names what is checked out, without what it follows, since a fetch can change that. */
const placeOf = (one: CheckedOut | undefined) =>
  one && (one.kind === 'branch' ? `branch ${one.name}` : one.id);

/**
 * Fetches the commits of a pull request and switches to the local branch for them. Nothing is switched when something else
 * was checked out during the fetch.
 */
export async function goToPull(
  deps: CheckoutDeps,
  wt: RepoWorktree,
  { facts, kind, name, pull }: PullTarget,
  signal: AbortSignal,
): Promise<CheckoutEnd> {
  const { actions, gate, runner } = deps;
  const { remote } = pull;
  const before = await readCheckedOut(runner, wt, signal);
  const checkOut = async (
    wanted: Omit<Parameters<typeof checkOutAt>[2], 'name'>,
  ): Promise<CheckoutEnd> => {
    if (signal.aborted) {
      return CANCELLED;
    }
    const now = await readCheckedOut(runner, wt);
    return before.ok && now.ok && placeOf(before.value) === placeOf(now.value)
      ? checkOutAt(deps, wt, { ...wanted, name }, signal)
      : { kind: 'refused', reason: 'changed' };
  };
  if (kind === 'branch') {
    if (await isOfOtherRemote(runner, wt, name, remote)) {
      return { kind: 'refused', reason: 'other-remote' };
    }
    const follows = remoteBranch(remote, name);
    const end = await whileHeld(gate, wt, async () => {
      const fetched = await runPreviewed(
        await actions.preview(wt, 'fetch', { remote }),
        (preview) => actions.run(preview, {}),
        signal,
      );
      if (fetched.kind !== 'done') {
        return fetched;
      }
      const tip = (await isTracked(runner, wt, remote, name, follows))
        ? await resolveCommit(runner, wt, follows)
        : undefined;
      return tip?.ok && tip.value !== undefined
        ? checkOut({ commit: tip.value, follows })
        : undefined;
    });
    if (end !== undefined) {
      return end;
    }
  }
  // It makes nothing but objects and can take long, so the views go on meanwhile.
  const brought = await bringHead(runner, pull, facts, signal);
  return brought.ok
    ? whileHeld(gate, wt, () => checkOut({ commit: facts.head }))
    : { kind: 'not-fetched', failure: brought.error };
}
