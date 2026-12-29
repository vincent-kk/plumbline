import {
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
  type Worktree,
} from '@plumbline/tools/git';

/** Makes `rev-parse` print whether the clone is shallow. */
const IS_SHALLOW = '--is-shallow-repository';

/** Lists only commits without parents, as a shallow clone shows the ones at its cut. */
const NO_PARENTS = '--max-parents=0';

/**
 * Tells whether a shallow clone lacks commits between the common commits and two others. git then
 * may have missed a newer common one, and says nothing.
 */
export async function isCut(
  runner: GitRunner,
  wt: Worktree,
  tips: readonly Sha[],
  common: readonly Sha[],
  signal?: AbortSignal,
): Promise<Result<boolean, GitError>> {
  const options = { background: true, signal };
  const shallow = await runner.run(
    wt,
    [GIT_SUBCOMMAND.revParse, IS_SHALLOW],
    options,
  );
  if (!shallow.ok || Buffer.from(shallow.value).toString().trim() !== 'true') {
    return shallow.ok ? { ok: true, value: false } : shallow;
  }
  const ends = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.revList,
      NO_PARENTS,
      ...tips,
      ...common.map((id) => `^${id}`),
    ],
    options,
  );
  return ends.ok ? { ok: true, value: ends.value.length > 0 } : ends;
}
