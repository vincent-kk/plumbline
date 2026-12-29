import {
  fieldsForm,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  readRecords,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '@plumbline/tools/git';
import { STASH_REF } from '../../constants/refFolders';
import type { GraphStash } from '../../types/graphRefs';

/** Lists the entries of a reference's log instead of the commits before it. */
const WALK_LOG = '--walk-reflogs';

/** The commit, its parents, the entry's place as git names it, and its message. */
const FORM = fieldsForm(['%H', '%P', '%gd', '%gs']);

/**
 * Reads the entries of the stash in one background call, the newest first. git passes over one
 * whose commit is missing, and the later ones keep their places.
 * @param wt - A worktree of a repository that has a stash; git fails without one.
 */
export async function readStashes(
  runner: GitRunner,
  wt: Worktree,
  signal?: AbortSignal,
): Promise<Result<readonly GraphStash[], GitError>> {
  const args = [WALK_LOG, GIT_OPTION.nulTerminated, FORM.option, STASH_REF];
  const listed = await runner.run(
    wt,
    [GIT_SUBCOMMAND.log, ...args, GIT_OPTION.beforePaths],
    { background: true, signal },
  );
  if (!listed.ok) {
    return listed;
  }
  const value = readRecords(listed.value, FORM.count).map(
    ([commit = '', parents = '', name = '', message = '']) => {
      const [parent = ''] = parents.split(' ');
      return { name, message, commit, parent };
    },
  );
  return { ok: true, value };
}
