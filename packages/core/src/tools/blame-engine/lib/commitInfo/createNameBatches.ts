import type { GitError, Sha } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';

/** Reads the names of some commits, or gives why it could not. */
type ReadNames = (
  wt: RepoWorktree,
  commits: readonly Sha[],
) => Promise<GitError | undefined>;

/** Why a call brought nothing: git told it, or could not be started. */
type Failure = { readonly error: GitError } | { readonly thrown: unknown };

/** One call for all that was asked for at once. */
interface Batch {
  readonly commits: Set<Sha>;
  /** How many wait for it. */
  waiting: number;
  /** Resolves in any case. */
  readonly ended: Promise<Failure | undefined>;
}

/** The calls of one worktree. */
interface Calls {
  /** The one that runs, and the one after it. */
  running?: Batch;
  next?: Batch;
}

/**
 * Puts together what is asked for at once, as VS Code asks for the text above each function of a file by itself: a start of
 * git for each would take most of the time. What is asked for in one turn goes together, what comes while git runs goes with
 * the next call, and what a call already reads is only waited for.
 * @param read - Asks git for all of some names.
 * @returns Reads names. After the failure of a call that several wait for, each asks for its own alone: one commit that git
 *   cannot read must not take the names from the others.
 */
export function createNameBatches(read: ReadNames): ReadNames {
  const worktrees = new Map<string, Calls>();
  /** Begins the batch after the one that runs. */
  const begin = (wt: RepoWorktree, calls: Calls): Batch => {
    const commits = new Set<Sha>();
    const { running } = calls;
    const work = async () => {
      await (running?.ended ?? new Promise(setImmediate));
      calls.running = batch;
      delete calls.next;
      const failure = await read(wt, [...commits]).then(
        (error) => error && { error },
        (thrown: unknown) => ({ thrown }),
      );
      delete calls.running;
      return failure;
    };
    const batch: Batch = { commits, waiting: 0, ended: work() };
    calls.next = batch;
    return batch;
  };
  return async (wt, asked) => {
    const calls = worktrees.get(wt.gitDir) ?? {};
    worktrees.set(wt.gitDir, calls);
    const { running } = calls;
    const isRead = (commit: Sha) => running?.commits.has(commit) ?? false;
    const others = asked.filter((commit) => !isRead(commit));
    const batches = running && others.length < asked.length ? [running] : [];
    if (others.length > 0) {
      const next = calls.next ?? begin(wt, calls);
      others.forEach((commit) => next.commits.add(commit));
      batches.push(next);
    }
    batches.forEach((batch) => (batch.waiting += 1));
    const failures = await Promise.all(batches.map(({ ended }) => ended));
    const at = failures.findIndex((failure) => failure !== undefined);
    const failure = failures[at];
    if ((batches[at]?.waiting ?? 0) > 1) {
      return read(wt, asked);
    }
    if (failure && 'thrown' in failure) {
      throw failure.thrown;
    }
    return failure?.error;
  };
}
