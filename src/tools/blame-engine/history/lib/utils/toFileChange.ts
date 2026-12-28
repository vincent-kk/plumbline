import { ADDED, DELETED } from '../../constants/changeLetters';
import type { FileChange, HistoryEntry } from '../../types/history';
import type { PathChange } from '../../types/sideWalk';

/**
 * Tells the paths of a file on both sides of a commit.
 * @param parents - Those of the commit, as `%P` prints them.
 * @param change - What git says that the commit did; missing where it says nothing.
 * @param isUnsure - Whether git looked only for renamed files whose content stayed the same.
 */
export function toFileChange(
  entry: HistoryEntry,
  parents: string,
  change: PathChange | undefined,
  isUnsure: boolean,
): FileChange {
  const { letter, paths = [] } = change ?? {};
  const [parent = ''] = parents.split(' ');
  const [before] = letter === ADDED ? [] : paths;
  const after = letter === DELETED ? undefined : paths.at(-1);
  // The first commit of all has nothing that it could rename.
  const mayBeRenamed = isUnsure && letter === ADDED && parent !== '';
  return {
    ...entry,
    ...(after !== undefined && { path: after }),
    ...(before !== undefined && { previous: { commit: parent, path: before } }),
    ...(mayBeRenamed && { mayBeRenamed }),
  };
}
