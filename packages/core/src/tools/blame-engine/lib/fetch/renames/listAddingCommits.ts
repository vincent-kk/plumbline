import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { EACH_PARENT } from '#core/tools/blame-engine/constants/gitTexts';

/** Keeps the commits that add the path, which is where a rename may have happened. */
const ONLY_ADDED = '--diff-filter=A';

/** Leaves out the changes, which a compared merge would print. */
const NO_CHANGES = '--no-patch';

/** Prints the commit id alone. */
const COMMIT_ID_FORMAT = '--format=%H';

/**
 * Lists the commits that gave a file the name `path`, merges included, comparing trees only, so a
 * `blob:none` clone answers without fetching.
 * @param head - The commit whose history is searched.
 * @returns Their ids, newest first; none when the listing failed.
 */
export async function listAddingCommits(
  runner: GitRunner,
  wt: RepoWorktree,
  head: Sha,
  path: Uint8Array,
  signal?: AbortSignal,
): Promise<Sha[]> {
  const listed = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.log,
      EACH_PARENT,
      GIT_OPTION.noRenames,
      ONLY_ADDED,
      NO_CHANGES,
      COMMIT_ID_FORMAT,
      head,
      GIT_OPTION.beforePaths,
      Buffer.from(path).toString(),
    ],
    { background: true, signal },
  );
  return listed.ok
    ? [...new Set(Buffer.from(listed.value).toString().split('\n'))].filter(
        Boolean,
      )
    : [];
}
