import {
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '#core/tools/git';

/** The `commit-graph` verb that writes the graph file. */
const WRITE = 'write';

/** Puts every commit reachable from a reference into the graph. */
const REACHABLE = '--reachable';

/** Adds the Bloom filters of the paths each commit changed. */
const CHANGED_PATHS = '--changed-paths';

/**
 * Writes the repository's commit graph with changed-path Bloom filters, as the user
 * asked (card `git-8`): `commit-graph write --reachable --changed-paths`, once.
 * @returns Nothing, or the git failure.
 */
export async function optimizeRepository(
  runner: Pick<GitRunner, 'run'>,
  wt: Worktree,
  signal?: AbortSignal,
): Promise<Result<void, GitError>> {
  const written = await runner.run(
    wt,
    [GIT_SUBCOMMAND.commitGraph, WRITE, REACHABLE, CHANGED_PATHS],
    {
      userAction: true,
      signal,
    },
  );
  return written.ok ? { ok: true, value: undefined } : written;
}
