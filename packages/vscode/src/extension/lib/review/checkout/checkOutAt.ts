import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type {
  CheckoutDeps,
  CheckoutEnd,
} from '#vscode/extension/types/checkout';
import { fastForward } from './fastForward';
import { runPreviewed } from './runPreviewed';
import { switchTo } from './switchTo';

/** The local branch for the commits of a pull request. */
interface Wanted {
  /** Its short name. */
  readonly name: string;
  /** The newest of its commits, which is here. */
  readonly commit: Sha;
  /** The whole name of the remote-tracking branch that a new one follows; missing when there is none to follow. */
  readonly follows?: string;
}

/** Switches to a local branch, which is made when there is none, and else moved on when it only lacks commits. */
export async function checkOutAt(
  deps: CheckoutDeps,
  wt: RepoWorktree,
  { commit, follows, name }: Wanted,
  signal: AbortSignal,
): Promise<CheckoutEnd> {
  const { actions } = deps;
  const switched = await switchTo(actions, wt, name, signal);
  if (switched.kind === 'done') {
    return { ...switched, ...(await fastForward(deps, wt, name, commit)) };
  }
  if (switched.kind !== 'refused' || switched.reason !== 'not-found') {
    return switched;
  }
  return follows === undefined
    ? runPreviewed(
        await actions.preview(wt, 'create-branch', { name, commit }),
        (preview) => actions.run(preview, { switchesToIt: true }),
        signal,
      )
    : runPreviewed(
        await actions.preview(wt, 'track-branch', {
          ...{ name, remoteBranch: follows },
        }),
        (preview) => actions.run(preview, {}),
        signal,
      );
}
