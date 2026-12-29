import type { Subject } from '../../types/subject';

/** Tells whether both are one commit of one worktree. The same commit can be in two that are open. */
export const isSameCommit = (
  one: Subject | undefined,
  other: Subject | undefined,
): boolean =>
  one?.kind === 'commit' &&
  other?.kind === 'commit' &&
  one.commit === other.commit &&
  one.worktree.gitDir === other.worktree.gitDir;
