import { GIT_OPTION, GIT_SUBCOMMAND, type GitRunner } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';

/** Makes `ls-tree` print paths alone. */
const NAME_ONLY = '--name-only';

/**
 * Tells whether a revision surely lacks a path, in one background call. `blame` says the
 * same of a path that is not there and of one whose tree a partial clone has not fetched;
 * `ls-tree` fails for the second.
 * @param revision - A commit id, or `HEAD`.
 */
export async function isAbsentAt(
  runner: GitRunner,
  wt: RepoWorktree,
  path: Uint8Array,
  revision: string,
  signal?: AbortSignal,
): Promise<boolean> {
  const listed = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.lsTree,
      NAME_ONLY,
      revision,
      GIT_OPTION.beforePaths,
      Buffer.from(path).toString(),
    ],
    { background: true, signal },
  );
  return listed.ok && listed.value.length === 0;
}
