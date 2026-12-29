import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  isNo,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
  type Worktree,
} from '#core/tools/git';

/**
 * Reads the commit a name stands for, in a background call.
 * @param name - `HEAD`, a full name under `refs/`, or a whole or shortened id. git reads
 *   it as a revision, so a caller checks text it did not write.
 * @returns The whole id; `undefined` when git names no one commit for it, as for a missing
 *   or broken reference, an unborn branch or an id several commits share.
 */
export async function resolveCommit(
  runner: Pick<GitRunner, 'run'>,
  wt: Worktree,
  name: string,
  signal?: AbortSignal,
): Promise<Result<Sha | undefined, GitError>> {
  const found = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.revParse,
      GIT_OPTION.verify,
      GIT_OPTION.verifyQuietly,
      `${name}^{commit}`,
    ],
    { background: true, signal },
  );
  if (found.ok) {
    return { ok: true, value: Buffer.from(found.value).toString().trim() };
  }
  return isNo(found.error) ? { ok: true, value: undefined } : found;
}
