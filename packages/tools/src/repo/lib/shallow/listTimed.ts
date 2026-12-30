import {
  fieldsForm,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  readRecords,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
} from '#tools/git';
import type { RepoWorktree } from '../../types/repoWorktree';

/** Prints the id, the parents that this clone knows, and the time of the commit. */
const FORM = fieldsForm(['%H', '%P', '%ct']);

/** A commit with what tells its place in the history. */
export interface TimedCommit {
  readonly id: Sha;
  /** Those that git tells of: none at the end of a shallow clone. */
  readonly parents: readonly Sha[];
  /** When it was committed, in Unix seconds. */
  readonly time: number;
}

/**
 * Lists commits with their times.
 * @param which - Words of `log` that name them, and their order.
 */
export async function listTimed(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  which: readonly string[],
  signal?: AbortSignal,
): Promise<Result<readonly TimedCommit[], GitError>> {
  const { beforePaths, noShowSignature, nulTerminated } = GIT_OPTION;
  const form = [noShowSignature, nulTerminated, FORM.option];
  const listed = await runner.run(
    wt,
    [GIT_SUBCOMMAND.log, ...form, ...which, beforePaths],
    { background: true, signal },
  );
  if (!listed.ok) {
    return listed;
  }
  const commits = readRecords(listed.value, FORM.count).map(
    ([id = '', parents = '', time = '']) => ({
      ...{ id, parents: parents.split(' ') },
      time: Number(time),
    }),
  );
  return { ok: true, value: commits };
}
