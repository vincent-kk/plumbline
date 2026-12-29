import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  isNo,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '#core/tools/git';
import type { GitUser } from '#core/tools/repo/types/gitUser';

/** The config keys of the user's name and email, each before a line feed and its value. */
const USER_KEYS = '^user\\.(name|email)$';
const ENTRY = /^user\.(name|email)\n(.*)$/s;

/**
 * Reads the worktree's `user.name` and `user.email` in one call of git, which resolves them from the worktree, repository, global
 * and system configuration (card `len-22`).
 * @returns Both trimmed, without one that is unset or empty, or the failure.
 */
export async function readUser(
  runner: GitRunner,
  wt: Worktree,
): Promise<Result<GitUser, GitError>> {
  const read = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.config,
      GIT_OPTION.configGetRegexp,
      GIT_OPTION.nulTerminated,
      USER_KEYS,
    ],
    { background: true },
  );
  if (!read.ok) {
    return isNo(read.error) ? { ok: true, value: {} } : read;
  }
  // git tells every file that sets a key, and the last one is what it goes by.
  const last = new Map(
    Buffer.from(read.value)
      .toString()
      .split('\0')
      .flatMap((entry) => {
        const [, key, value = ''] = ENTRY.exec(entry) ?? [];
        return key === undefined ? [] : [[key, value.trim()] as const];
      }),
  );
  const [name, email] = [last.get('name'), last.get('email')];
  return {
    ok: true,
    value: { ...(name && { name }), ...(email && { email }) },
  };
}
