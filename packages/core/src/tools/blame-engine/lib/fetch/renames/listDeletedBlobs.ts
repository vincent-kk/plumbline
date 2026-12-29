import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import {
  EACH_PARENT,
  FULL_OBJECT_IDS,
  NO_COMMIT_TEXT,
  RAW_CHANGES,
} from '#core/tools/blame-engine/constants/gitTexts';

/** Shows the named commits alone, without their history. */
const NO_WALK = '--no-walk';

/** Keeps the files a commit deletes. */
const ONLY_DELETED = '--diff-filter=D';

/** One deleted regular file or link in `--raw -z` output; a submodule has no blob here. */
const DELETED_BLOB = /:1[02]\d{4} 000000 ([0-9a-f]+) 0+ D\0/g;

/**
 * Lists the blobs of the files `commits` delete, a merge against each parent: the ones git compares to find where a
 * file those commits add came from.
 * @returns The blob ids; none when the listing failed.
 */
export async function listDeletedBlobs(
  runner: GitRunner,
  wt: RepoWorktree,
  commits: readonly Sha[],
  signal?: AbortSignal,
): Promise<Sha[]> {
  const listed = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.log,
      NO_WALK,
      EACH_PARENT,
      GIT_OPTION.noRenames,
      ONLY_DELETED,
      RAW_CHANGES,
      FULL_OBJECT_IDS,
      GIT_OPTION.nulTerminated,
      NO_COMMIT_TEXT,
      ...commits,
      GIT_OPTION.beforePaths,
    ],
    { background: true, signal },
  );
  return listed.ok
    ? [
        ...Buffer.from(listed.value).toString('latin1').matchAll(DELETED_BLOB),
      ].flatMap(([, blob]) => (blob === undefined ? [] : [blob]))
    : [];
}
