import type { GitError, GitRunner, Result, Sha } from '#core/tools/git';
import { createCommitMemory, type RepoWorktree } from '#core/tools/repo';
import { REMOTE_REFERENCES } from '../../constants/references';
import { findReached } from './findReached';
import { listOutside } from './listOutside';

/** Knows which commits the remote-tracking references contain, as of the last fetch. */
export interface Reach {
  /**
   * Lists the commits that no reference of a remote contains.
   * @param commits - Full ids of commits the repository has.
   * @param remote - The name of the remote; `undefined` stands for all of them.
   */
  outside(
    wt: RepoWorktree,
    commits: readonly Sha[],
    remote: string | undefined,
    signal?: AbortSignal,
  ): Promise<Result<readonly Sha[], GitError>>;
  /** Forgets the answers of a repository, whose remote-tracking references changed. */
  forget(commonDir: string): void;
}

/**
 * Creates the memory of what remotes contain. A quick call answers for the commits that are
 * contained; the full walk is made only for the others, once per remote and commit.
 * @param limit - How many answers are kept; those of a window without it.
 */
export function createReach(runner: GitRunner, limit?: number): Reach {
  const known = createCommitMemory<boolean>({ limit });
  /** How often a repository was forgotten: an answer that was on its way then must not count afterwards. */
  const eras = new Map<string, number>();
  const eraOf = (commonDir: string) => eras.get(commonDir) ?? 0;
  return {
    outside: async (wt, commits, remote, signal) => {
      const references =
        remote === undefined
          ? REMOTE_REFERENCES
          : `${REMOTE_REFERENCES}=${remote}`;
      const place = [wt.commonDir, eraOf(wt.commonDir), references].join('\0');
      // Taken before git is waited for, since others can push it out meanwhile.
      const isIn = new Map(
        commits.map((commit) => [commit, known.get(place, commit)]),
      );
      const open = commits.filter((commit) => isIn.get(commit) === undefined);
      if (open.length > 0) {
        const quick = await listOutside(runner, wt, open, references, signal);
        if (!quick.ok) {
          return quick;
        }
        const doubtful = new Set(quick.value);
        if (doubtful.size > 0) {
          const reached = await findReached(
            runner,
            wt,
            quick.value,
            references,
            signal,
          );
          if (!reached.ok) {
            return reached;
          }
          reached.value.forEach((commit) => doubtful.delete(commit));
        }
        open.forEach((commit) => {
          isIn.set(commit, !doubtful.has(commit));
          known.set(place, commit, !doubtful.has(commit));
        });
      }
      const outside = commits.filter((commit) => isIn.get(commit) === false);
      return { ok: true, value: outside };
    },
    forget: (commonDir) => {
      known.forget(`${commonDir}\0`);
      eras.set(commonDir, eraOf(commonDir) + 1);
    },
  };
}
