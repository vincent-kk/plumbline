import { createHash } from 'node:crypto';
import { GIT_SUBCOMMAND, type GitRunner, type Worktree } from '#tools/git';
import { readBoundaries, type RepoWorktree } from '#tools/repo';

/** Makes `for-each-ref` print the commit and the name of each reference. */
const COMMIT_AND_NAME = '--format=%(objectname) %(refname)';

/** The folder of the remote-tracking references. */
const REMOTE_FOLDER = 'refs/remotes';

/**
 * What a change can have made wrong: which remotes have a commit, and with another history, as when a shallow clone was deepened, also
 * what was found in it.
 */
export type HistoryChange = 'references' | 'history';

/** What is remembered of a worktree. */
interface Noted {
  readonly references: string;
  readonly boundaries: string;
}

/** Remembers the remote-tracking references of worktrees, and where their history ends. */
export interface ReferenceMemory {
  /** Reads them, unless they are remembered; call it before anything is concluded from them. */
  note(wt: RepoWorktree, signal?: AbortSignal): Promise<void>;
  /**
   * Reads them again and tells what differs, if anything does. A list that is not remembered or cannot be read counts as
   * other references.
   */
  findChange(wt: RepoWorktree): Promise<HistoryChange | undefined>;
}

/** Reads a digest of the names and commits, in one background call. */
async function readDigest(
  runner: GitRunner,
  wt: Worktree,
  signal?: AbortSignal,
): Promise<string | undefined> {
  const args = [GIT_SUBCOMMAND.forEachRef, COMMIT_AND_NAME, REMOTE_FOLDER];
  const listed = await runner.run(wt, args, { background: true, signal });
  return listed.ok
    ? createHash('sha256').update(listed.value).digest('hex')
    : undefined;
}

/** Reads what is remembered; nothing when git failed. */
const readNoted = async (
  runner: GitRunner,
  wt: RepoWorktree,
  signal?: AbortSignal,
): Promise<Noted | undefined> => {
  const [references, boundaries] = await Promise.all([
    readDigest(runner, wt, signal),
    readBoundaries(wt),
  ]);
  return references === undefined ? undefined : { references, boundaries };
};

/**
 * Creates the memory. It is kept by worktree although worktrees share these references,
 * because each worktree hears of a change by itself and has its own answers to forget.
 */
export function createReferenceMemory(runner: GitRunner): ReferenceMemory {
  const known = new Map<string, Noted>();
  const comparisons = new Map<string, Promise<HistoryChange | undefined>>();
  const compare = async (
    wt: RepoWorktree,
  ): Promise<HistoryChange | undefined> => {
    const before = known.get(wt.gitDir);
    const now = await readNoted(runner, wt);
    if (now === undefined) {
      known.delete(wt.gitDir);
      return 'references';
    }
    known.set(wt.gitDir, now);
    if (before !== undefined && before.boundaries !== now.boundaries) {
      return 'history';
    }
    return before?.references === now.references ? undefined : 'references';
  };
  return {
    note: async (wt, signal) => {
      if (!known.has(wt.gitDir)) {
        const now = await readNoted(runner, wt, signal);
        if (now !== undefined) {
          known.set(wt.gitDir, now);
        }
      }
    },
    findChange: (wt) => {
      const running = comparisons.get(wt.gitDir) ?? Promise.resolve(undefined);
      const next = running.then(() => compare(wt));
      comparisons.set(wt.gitDir, next);
      return next;
    },
  };
}
