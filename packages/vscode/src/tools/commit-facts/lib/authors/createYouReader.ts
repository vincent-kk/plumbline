import type { CommitInfoReader } from '@plumbline/core/tools/blame-engine';
import type { GitUser, RepoWorktree } from '@plumbline/core/tools/repo';
import type { GitError, Result, Sha } from '@plumbline/core/tools/git';
import { ownName } from './ownName';
import { withYou } from './withYou';

/** The user's own commits that are remembered of a worktree, the last ones read. */
const OWN_COMMITS_KEPT = 16;

/** Reads commits, and knows which of them are the user's own. */
export interface YouReader extends CommitInfoReader {
  /** Gives some of the user's own commits that were read, the last one first. It reads nothing. */
  ownCommits(wt: RepoWorktree): readonly Sha[];
  /** Gives the name of the user by `ownName`, as the author of what is not committed yet. It never fails. */
  userName(wt: RepoWorktree): Promise<string>;
}

/**
 * Wraps the commit reader so that it marks the author of the user's own commits (card
 * `len-22`), reading each worktree's user once for the session.
 * @param readUser - Reads a worktree's `user.name` and `user.email`. When it fails, the commits keep their names, a word stands
 *   for that of the user, and the next read asks again.
 */
export function createYouReader(
  commits: CommitInfoReader,
  readUser: (wt: RepoWorktree) => Promise<Result<GitUser, GitError>>,
): YouReader {
  const users = new Map<string, Promise<GitUser>>();
  const own = new Map<string, readonly Sha[]>();
  const readAnew = async (wt: RepoWorktree): Promise<GitUser> => {
    const read = await readUser(wt).catch(() => undefined);
    if (read?.ok) {
      return read.value;
    }
    users.delete(wt.gitDir);
    return {};
  };
  const userOf = (wt: RepoWorktree) => {
    const user = users.get(wt.gitDir) ?? readAnew(wt);
    users.set(wt.gitDir, user);
    return user;
  };
  return {
    read: async (wt, ids) => {
      const [read, { email }] = await Promise.all([
        commits.read(wt, ids),
        userOf(wt),
      ]);
      if (!read.ok) {
        return read;
      }
      const told = [...read.value].map(
        ([id, info]) => [id, withYou(info, email)] as const,
      );
      const seen = told
        .filter(([id, info]) => info !== read.value.get(id))
        .map(([id]) => id);
      const all = new Set([...seen, ...(own.get(wt.gitDir) ?? [])]);
      own.set(wt.gitDir, [...all].slice(0, OWN_COMMITS_KEPT));
      return { ok: true, value: new Map(told) };
    },
    ownCommits: ({ gitDir }) => own.get(gitDir) ?? [],
    userName: async (wt) => ownName((await userOf(wt)).name ?? ''),
  };
}
