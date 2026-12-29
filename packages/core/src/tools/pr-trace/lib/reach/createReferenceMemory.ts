import { createHash } from 'node:crypto';
import { GIT_SUBCOMMAND, type GitRunner, type Worktree } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';

/** Makes `for-each-ref` print the commit and the name of each reference. */
const COMMIT_AND_NAME = '--format=%(objectname) %(refname)';

/** The folder of the remote-tracking references. */
const REMOTE_FOLDER = 'refs/remotes';

/** Remembers the remote-tracking references of worktrees. */
export interface ReferenceMemory {
  /** Reads them, unless they are remembered; call it before anything is concluded from them. */
  note(wt: RepoWorktree, signal?: AbortSignal): Promise<void>;
  /**
   * Reads them again and tells whether a name or a commit differs. A list that is not
   * remembered or cannot be read counts as changed.
   */
  hasChanged(wt: RepoWorktree): Promise<boolean>;
}

/** Reads a digest of the names and commits, in one background call. */
async function readDigest(
  runner: GitRunner,
  wt: Worktree,
  signal?: AbortSignal,
) {
  const args = [GIT_SUBCOMMAND.forEachRef, COMMIT_AND_NAME, REMOTE_FOLDER];
  const listed = await runner.run(wt, args, { background: true, signal });
  return listed.ok
    ? createHash('sha256').update(listed.value).digest('hex')
    : undefined;
}

/**
 * Creates the memory. It is kept by worktree although worktrees share these references,
 * because each worktree hears of a change by itself and has its own answers to forget.
 */
export function createReferenceMemory(runner: GitRunner): ReferenceMemory {
  const digests = new Map<string, string>();
  const comparisons = new Map<string, Promise<boolean>>();
  const compare = async (wt: RepoWorktree) => {
    const before = digests.get(wt.gitDir);
    const now = await readDigest(runner, wt);
    if (now === undefined) {
      digests.delete(wt.gitDir);
    } else {
      digests.set(wt.gitDir, now);
    }
    return now === undefined || before !== now;
  };
  return {
    note: async (wt, signal) => {
      if (!digests.has(wt.gitDir)) {
        const now = await readDigest(runner, wt, signal);
        if (now !== undefined) {
          digests.set(wt.gitDir, now);
        }
      }
    },
    hasChanged: (wt) => {
      const running = comparisons.get(wt.gitDir) ?? Promise.resolve(false);
      const next = running.then(() => compare(wt));
      comparisons.set(wt.gitDir, next);
      return next;
    },
  };
}
