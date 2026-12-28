import type { WorktreeMemory } from '../../types/worktreeMemory';
import type { GitFileHashes } from '../key/hashGitFiles';

/** What the remembered answers were found under. */
interface Conditions {
  readonly hashes: GitFileHashes;
  readonly version: string;
}

/**
 * Takes the present boundary hashes and git version into the memory. Another hash or
 * version than the remembered one forgets the answers, and another version the file paths
 * too, since a newer git may name them otherwise.
 * @param forget - Forgets the commits and ends the masks of the worktree.
 */
export function meetConditions(
  memory: WorktreeMemory,
  { hashes, version }: Conditions,
  forget: () => void,
): void {
  const { hashes: previous } = memory;
  const names = Object.keys(hashes) as (keyof GitFileHashes)[];
  const isMoved =
    previous !== undefined &&
    names.some((name) => previous[name] !== hashes[name]);
  const isReplaced = memory.version !== undefined && memory.version !== version;
  if (isMoved || isReplaced) {
    forget();
  }
  if (isReplaced) {
    memory.paths = undefined;
  }
  memory.hashes = hashes;
  memory.version = version;
}
