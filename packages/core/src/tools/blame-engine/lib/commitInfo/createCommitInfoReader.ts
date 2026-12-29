import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Sha,
} from '#core/tools/git';
import {
  createCommitMemory,
  type CommitsInUse,
  type RepoWorktree,
} from '#core/tools/repo';
import { COMMIT_FIELDS_FORMAT } from '../../constants/gitTexts';
import type { CommitInfo, CommitInfoReader } from '../../types/fileBlame';
import { isUncommitted } from '../isUncommitted';
import { createNameBatches } from './createNameBatches';
import { parseCommitInfo } from './parseCommitInfo';

const LOG = [
  GIT_SUBCOMMAND.log,
  GIT_OPTION.noWalk,
  GIT_OPTION.useMailmap,
  GIT_OPTION.encodingUtf8,
  GIT_OPTION.noShowSignature,
  GIT_OPTION.nulTerminated,
  COMMIT_FIELDS_FORMAT,
  GIT_OPTION.stdin,
];

/**
 * Creates the reader of card `bl-5`. Names, times and summaries stay in memory per
 * worktree git folder for the session, because `--use-mailmap` reads the worktree's
 * own `.mailmap`; nothing is shared between worktrees or clones. What is asked for at once
 * goes to git together.
 * @param runner - Starts the `log` calls, as background calls.
 * @param limit - How many commits are kept; those of a window without it.
 * @returns The reader.
 */
export function createCommitInfoReader(
  runner: GitRunner,
  limit?: number,
): CommitInfoReader {
  /** What is asked for now; its answer is taken from the memory once git has ended. */
  const asked = new Set<CommitsInUse>();
  const known = createCommitMemory<CommitInfo>({ limit, inUse: () => asked });
  /** Reads names into the memory of the worktree, or gives why git could not. */
  const readNames = async (
    wt: RepoWorktree,
    commits: readonly Sha[],
  ): Promise<GitError | undefined> => {
    const output = await runner.run(wt, LOG, {
      stdin: Buffer.from(`${commits.join('\n')}\n`),
      background: true,
    });
    if (!output.ok) {
      return output.error;
    }
    for (const [commit, info] of parseCommitInfo(output.value)) {
      known.set(wt.gitDir, commit, info);
    }
    return undefined;
  };
  const ask = createNameBatches(readNames);
  return {
    read: async (wt, commits) => {
      const { gitDir } = wt;
      const missing = [...new Set(commits)].filter(
        (commit) => !isUncommitted(commit) && !known.has(gitDir, commit),
      );
      const mine = { place: gitDir, commits };
      asked.add(mine);
      try {
        const error = missing.length > 0 ? await ask(wt, missing) : undefined;
        if (error !== undefined) {
          return { ok: false, error };
        }
        const found = new Map<Sha, CommitInfo>();
        for (const commit of commits) {
          const info = known.get(gitDir, commit);
          if (info !== undefined) {
            found.set(commit, info);
          }
        }
        return { ok: true, value: found };
      } finally {
        asked.delete(mine);
      }
    },
  };
}
