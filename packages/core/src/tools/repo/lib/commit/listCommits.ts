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

/** Prints the id, the author by the name that `.mailmap` gives, the author's time and the title. */
const FORM = fieldsForm(['%H', '%aN', '%at', '%s']);
/** The oldest first, and none before one that it is built on. */
const ORDER = ['--topo-order', '--reverse'];

/** A commit between two others. The author and the title are texts of others. */
export interface ListedCommit {
  readonly id: Sha;
  readonly author: string;
  /** In Unix seconds. */
  readonly authorTime: number;
  readonly title: string;
}

/**
 * Lists the commits that `head` has and `base` has not, such as those of a pull request, from the repository alone.
 */
export async function listCommits(
  runner: Pick<GitRunner, 'run'>,
  wt: Worktree,
  { base, head }: { readonly base: Sha; readonly head: Sha },
  signal?: AbortSignal,
): Promise<Result<readonly ListedCommit[], GitError>> {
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
