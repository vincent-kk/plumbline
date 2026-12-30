import {
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '@plumbline/tools/git';

/** Makes `rev-parse` print whether the clone is shallow. */
const IS_SHALLOW = '--is-shallow-repository';

/** Tells whether a repository is a shallow clone, whose history ends somewhere. */
export async function isShallow(
  runner: GitRunner,
  wt: Worktree,
  signal?: AbortSignal,
): Promise<Result<boolean, GitError>> {
  const args = [GIT_SUBCOMMAND.revParse, IS_SHALLOW];
  const told = await runner.run(wt, args, { background: true, signal });
  return told.ok
    ? { ok: true, value: Buffer.from(told.value).toString().trim() === 'true' }
    : told;
}
