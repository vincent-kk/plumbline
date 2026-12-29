import type { Sha } from '@plumbline/core/tools/git';
import {
  readCheckedOut,
  resolveCommit,
  type RepoWorktree,
} from '@plumbline/core/tools/repo';
import type {
  CheckoutDeps,
  CheckoutEnd,
} from '#vscode/extension/types/checkout';

/** git needs a message for a merge, and uses none where it only moves the branch. */
const UNUSED_MESSAGE = 'Fast-forward';
/** Leads to the newest stash. */
const NEWEST_STASH = 'refs/stash';

/**
 * Moves the branch that was just switched to on to a commit, when it only lacks commits. The graph has no operation for
 * it: its merge can make a commit, and its pull follows other settings and needs a branch that is followed.
 * @param branch - Its short name. git moves whatever is checked out, and the user can have gone elsewhere since the switch.
 * @returns `done`, with git's words when the branch stays where it is; the reason `changed` when another one is checked out.
 */
export async function fastForward(
  { gate, runner, writer }: Omit<CheckoutDeps, 'actions'>,
  wt: RepoWorktree,
  branch: string,
  to: Sha,
): Promise<Extract<CheckoutEnd, { kind: 'done' | 'refused' }>> {
  const commitOf = async (name: string) => {
    const found = await resolveCommit(runner, wt, name);
    return found.ok ? found.value : undefined;
  };
  const isThere = async () => {
    const found = await readCheckedOut(runner, wt);
    const here = found.ok ? found.value : undefined;
    return here?.kind === 'branch' && here.name === branch;
  };
  const changed = { kind: 'refused', reason: 'changed' } as const;
  if ((await commitOf('HEAD')) === to) {
    return (await isThere()) ? { kind: 'done' } : changed;
  }
  const stash = await commitOf(NEWEST_STASH);
  const held = await writer.hold(wt, async (write) => {
    const release = gate.hold(wt.commonDir);
    let isMoved = false;
    try {
      if (!(await isThere())) {
        return changed;
      }
      isMoved = true;
      return await write({
        ...{ form: 'merge', id: to, message: UNUSED_MESSAGE },
        fastForward: 'only',
      });
    } finally {
      await release(isMoved);
    }
  });
  const end = held.held ? held.value : undefined;
  if (end?.kind === 'refused') {
    return end;
  }
  const text = end && 'text' in end ? end.text : '';
  if (end?.kind !== 'exited' || end.exitCode !== 0) {
    return { kind: 'done', notUpdated: text };
  }
  // By a setting of the user git puts changes away meanwhile. It ends well also when they do not fit any more, and then
  // leaves them in a stash. Its words for that are in the language of the user.
  const isLeft = (await commitOf(NEWEST_STASH)) !== stash;
  return { kind: 'done', ...(isLeft && { said: text }) };
}
