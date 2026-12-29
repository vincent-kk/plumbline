import * as path from 'node:path';
import {
  GIT_BOUNDARY_FILE,
  GIT_STATE_NAME,
} from '../../constants/gitFileNames';
import type { RepoChange } from '../../types/repoWorktree';

/** The flags one file event can set; `gone` and `stopped` are decided when events settle. */
export type ChangeKinds = Omit<RepoChange, 'gone' | 'stopped'>;

const EVERY_KIND: ChangeKinds = {
  head: true,
  refs: true,
  shallow: true,
  grafts: true,
};

/** The suffix of the file git writes before it renames it into place. */
export const LOCK_SUFFIX = '.lock';

/** `name` or the lock file git writes and renames into it. */
const isFile = (relative: string, name: string) =>
  relative === name || relative === `${name}${LOCK_SUFFIX}`;

/** `relative` is `folder` itself or lies inside it. */
const isUnder = (relative: string, folder: string) =>
  relative === folder || relative.startsWith(`${folder}/`);

/** What another worktree has checked out changed; `common` is relative to the common folder. */
const isOtherCheckout = (common: string) => {
  const [folder, , ...rest] = common.split('/');
  const inside = folder === GIT_STATE_NAME.worktrees ? rest.join('/') : common;
  return (
    isFile(inside, GIT_STATE_NAME.head) ||
    isUnder(inside, GIT_STATE_NAME.reftable)
  );
};

/**
 * Tells which of a worktree's states a file event in its git folders may have changed
 * (card `repo-2`). A `reftable/` change, in the common folder or in the worktree's own
 * git folder, counts as `HEAD` and references both, because a reftable repository keeps
 * `HEAD` in its tables. What a branch follows and which worktree has it count as references too.
 * @param dirs - The worktree's own git folder and its common folder.
 * @param changedPath - Absolute path of the changed entry; `undefined` when the
 *   platform gave no file name, which may be any change.
 */
export function classifyChange(
  dirs: { readonly gitDir: string; readonly commonDir: string },
  changedPath: string | undefined,
): ChangeKinds {
  if (changedPath === undefined) {
    return EVERY_KIND;
  }
  const own = path.relative(dirs.gitDir, changedPath).split(path.sep).join('/');
  const common = path
    .relative(dirs.commonDir, changedPath)
    .split(path.sep)
    .join('/');
  // A linked worktree of a reftable repository keeps its HEAD in its own reftable/.
  const reftable =
    isUnder(common, GIT_STATE_NAME.reftable) ||
    isUnder(own, GIT_STATE_NAME.reftable);
  const head = isFile(own, GIT_STATE_NAME.head) || reftable;
  return {
    head,
    refs:
      isUnder(common, GIT_STATE_NAME.refs) ||
      isFile(common, GIT_STATE_NAME.packedRefs) ||
      isFile(common, GIT_STATE_NAME.config) ||
      (!head && isOtherCheckout(common)) ||
      reftable,
    shallow: isFile(common, GIT_BOUNDARY_FILE.shallow),
    grafts: isFile(common, GIT_BOUNDARY_FILE.grafts),
  };
}
