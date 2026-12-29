import {
  fieldsForm,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  readRecords,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
  type Worktree,
} from '#core/tools/git';
import type { CommitSpan } from '../../types/comparison';

/** Prints the id, the author by the name that `.mailmap` gives, the author's time and the title. */
const FORM = fieldsForm(['%H', '%aN', '%at', '%s']);
/** The oldest first, and none before one that it is built on. */
const ORDER = ['--topo-order', '--reverse'];

/** A commit of a pull request. The author and the title are texts of others. */
export interface PullCommit {
  readonly id: Sha;
  readonly author: string;
  /** In Unix seconds. */
  readonly authorTime: number;
  readonly title: string;
}

/**
 * Lists the commits that a pull request adds, from the repository alone.
 * @param span - The head of the pull request, and as `base` the commit it is compared with.
 */
export async function listCommits(
  runner: Pick<GitRunner, 'run'>,
  wt: Worktree,
  { base, head }: CommitSpan,
  signal?: AbortSignal,
): Promise<Result<readonly PullCommit[], GitError>> {
  const listed = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.log,
      ...ORDER,
      ...[GIT_OPTION.encodingUtf8, GIT_OPTION.noShowSignature],
      ...[GIT_OPTION.nulTerminated, FORM.option, head, `^${base}`],
      GIT_OPTION.beforePaths,
    ],
    { signal },
  );
  if (!listed.ok) {
    return listed;
  }
  const commits = readRecords(listed.value, FORM.count).map(
    ([id = '', author = '', time = '', title = '']) => ({
      ...{ id, author, title },
      authorTime: Number(time),
    }),
  );
  return { ok: true, value: commits };
}
