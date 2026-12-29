import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';

/** What `ls-tree` prints of a submodule: its mode, its type and the commit it is at. */
const SUBMODULE_ENTRY = /^160000 commit ([0-9a-f]+)\t/;

/**
 * Reads the commit that a submodule is at in a commit of the repository around it.
 * @param name - The path of the submodule in that commit.
 * @returns `undefined` when the path is no submodule there.
 */
export async function readLinkedCommit(
  runner: GitRunner,
  wt: RepoWorktree,
  commit: Sha,
  name: string,
  options: { readonly signal?: AbortSignal; readonly background: boolean },
): Promise<Sha | undefined> {
  const listed = await runner.run(
    wt,
    [GIT_SUBCOMMAND.lsTree, commit, GIT_OPTION.beforePaths, name],
    options,
  );
  const text = listed.ok ? Buffer.from(listed.value).toString('utf8') : '';
  return SUBMODULE_ENTRY.exec(text)?.[1];
}
