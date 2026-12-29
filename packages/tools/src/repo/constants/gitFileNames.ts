/** The files and folders of the git folders by which a change of a repository is noticed, by a watch and by a look. */
export const GIT_STATE_NAME = {
  /** The file of a worktree's git folder that names its checked-out commit. */
  head: 'HEAD',
  /** The file of settings, which holds what each branch follows and the remotes. */
  config: 'config',
  /** The folder with the git folders of linked worktrees. */
  worktrees: 'worktrees',
  /** The folder of loose references. */
  refs: 'refs',
  /** The file of packed references. */
  packedRefs: 'packed-refs',
  /** The folder of the tables of the reftable reference format. */
  reftable: 'reftable',
} as const;

/** The file of a worktree's git folder that holds what is staged. */
export const GIT_INDEX_FILE = 'index';

/** The files of the common git folder that move history boundaries, as paths below it. */
export const GIT_BOUNDARY_FILE = {
  /** Lists the commits a shallow clone is cut off at. */
  shallow: 'shallow',
  /** Replaces the parents of commits. */
  grafts: 'info/grafts',
} as const;
