import type {
  RepoChange,
  RepoWorktree,
  WorktreeWatch,
} from '@plumbline/core/tools/repo';
import type { BlameDependencies } from '../../types/blameDependencies';

/** The log line of a watch that the system does not keep. */
const WATCH_STOPPED_LOG =
  'watch stopped; HEAD and reference changes are seen up to a minute late';

/** The log line of the same watch once it is open again. */
const WATCH_BACK_LOG = 'watch opened again';

/** Tells whether a change says that anything may be another now. */
const isAny = ({ head, refs, shallow, grafts, gone }: RepoChange) =>
  head || refs || shallow || grafts || gone;

/**
 * Creates the HEAD and reference watches, one per worktree (card `repo-2`). A change
 * resets the keys on a `shallow` or grafts change, forgets a worktree whose git folder
 * is gone, and then reports the worktree. A watch that the system does not keep opens again by
 * itself; that is only logged.
 * @param onChange - Called with the git folder of a worktree that changed and what
 *   changed.
 * @returns `ensure`; the changes seen so far for tests; and `dispose`.
 */
export function createWatchSet(
  deps: Pick<BlameDependencies, 'watch' | 'log' | 'locator' | 'resetKeys'>,
  onChange: (gitDir: string, change: RepoChange) => void,
): {
  ensure(wt: RepoWorktree): void;
  changes(): { count: number; last: RepoChange | undefined };
  dispose(): void;
} {
  const watches = new Map<string, WorktreeWatch>();
  const stopped = new Set<string>();
  let count = 0;
  let last: RepoChange | undefined;
  const drop = (gitDir: string) => {
    watches.get(gitDir)?.dispose();
    watches.delete(gitDir);
    stopped.delete(gitDir);
  };
  const ensure = (wt: RepoWorktree) => {
    const { gitDir } = wt;
    if (watches.has(gitDir)) {
      return;
    }
    const watch = deps.watch(wt, (change) => {
      if (change.stopped !== stopped.has(gitDir)) {
        deps.log(change.stopped ? WATCH_STOPPED_LOG : WATCH_BACK_LOG);
        stopped[change.stopped ? 'add' : 'delete'](gitDir);
      }
      if (!isAny(change)) {
        return;
      }
      count += 1;
      last = change;
      if (change.gone) {
        deps.locator.forget(gitDir);
        drop(gitDir);
      } else if (change.shallow || change.grafts) {
        deps.resetKeys(wt);
      }
      onChange(gitDir, change);
    });
    watches.set(gitDir, watch);
  };
  return {
    ensure,
    changes: () => ({ count, last }),
    dispose: () => [...watches.keys()].forEach(drop),
  };
}
