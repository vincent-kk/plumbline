import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';

/** Makes `rev-list` list trees and blobs as well as commits. */
const LIST_OBJECTS = '--objects';

/** Makes `rev-list` print the missing objects instead of fetching them. */
const PRINT_MISSING = '--missing=print';

/**
 * Keeps the commits of every side of a merge. A path that `HEAD` no longer has would
 * otherwise lose the side on which it was changed.
 */
const FULL_HISTORY = '--full-history';

/** The start of a `rev-list` line that names a missing object. */
const MISSING_MARK = '?';

/**
 * Lists the objects of the histories of `paths` at `head`, on every side of a merge,
 * that a partial clone lacks, with the bounded `rev-list --objects --missing=print`, which never fetches (card `bl-10`).
 * @returns Their ids, or the failure; a `tree:0` clone fails here with `data-not-fetched`.
 */
export async function listMissingObjects(
  runner: GitRunner,
  wt: RepoWorktree,
  head: Sha,
  paths: readonly Uint8Array[],
  signal?: AbortSignal,
): Promise<Result<Sha[], GitError>> {
  const listed = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.revList,
      LIST_OBJECTS,
      PRINT_MISSING,
      FULL_HISTORY,
      head,
      GIT_OPTION.beforePaths,
      ...paths.map((path) => Buffer.from(path).toString()),
    ],
    { background: true, signal },
  );
  return listed.ok
    ? {
        ok: true,
        value: Buffer.from(listed.value)
          .toString()
          .split('\n')
          .flatMap((line) =>
            line.startsWith(MISSING_MARK) ? [line.slice(1).trim()] : [],
          ),
      }
    : listed;
}
