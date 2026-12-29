import {
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
  type Worktree,
} from '@plumbline/tools/git';

/** Makes `cat-file` print one line per object named on standard input. */
const BATCH_CHECK = '--batch-check=%(objecttype)';

/**
 * Finds the commits a repository lacks. It is a background call, so that a partial clone
 * tells what is missing instead of fetching it.
 * @param ids - Full commit ids.
 */
export async function missingCommits(
  runner: GitRunner,
  wt: Worktree,
  ids: readonly Sha[],
  signal?: AbortSignal,
): Promise<Result<readonly Sha[], GitError>> {
  const checked = await runner.run(wt, [GIT_SUBCOMMAND.catFile, BATCH_CHECK], {
    stdin: Buffer.from(`${ids.join('\n')}\n`),
    background: true,
    signal,
  });
  if (!checked.ok) {
    return checked;
  }
  const types = Buffer.from(checked.value).toString().split('\n');
  return { ok: true, value: ids.filter((_, at) => types[at] !== 'commit') };
}
