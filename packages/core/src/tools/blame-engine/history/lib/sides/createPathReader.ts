import {
  GIT_OPTION,
  type GitError,
  type Result,
  type Sha,
} from '#core/tools/git';
import { ADDED, RENAMED_OR_COPIED } from '../../constants/changeLetters';
import type {
  Ask,
  Lineage,
  PathChange,
  PathChanges,
} from '../../types/sideWalk';
import { readFormerPath } from './readFormerPath';
import { readPathChanges } from './readPathChanges';

/** The letters for a path that the parent has not. */
const GAINED: ReadonlySet<string> = new Set([ADDED, ...RENAMED_OR_COPIED]);

/** What a commit did to the file, if anything, and the path that each of its parents has it under. */
export interface Step {
  readonly change?: PathChange;
  readonly before: readonly string[];
}

/** Reads the step of a commit that has the file under a path. */
export type PathReader = (
  lineage: Lineage,
  path: string,
) => Promise<Result<Step, GitError>>;

/**
 * Creates the reader for the commits that lead to `head`. It asks git once for each path, and again only for a commit that
 * may have the file from another path.
 * @param moves - How alike a file has to be that a commit with one parent renamed.
 * @param first - A path of which the changes are known.
 */
export function createPathReader(
  ask: Ask,
  head: Sha,
  moves: string,
  first: readonly [path: string, changes: PathChanges],
): PathReader {
  const known = new Map([first]);
  const changesOf = async (
    path: string,
  ): Promise<Result<PathChanges, GitError>> => {
    const old = known.get(path);
    const read =
      old === undefined
        ? await readPathChanges(ask, head, path)
        : ({ ok: true, value: old } as const);
    if (read.ok) {
      known.set(path, read.value);
    }
    return read;
  };
  return async ([commit, ...parents], path) => {
    const read = await changesOf(path);
    if (!read.ok) {
      return read;
    }
    const { added, letters } = read.value;
    const isMerge = parents.length > 1;
    const letter = isMerge ? undefined : letters.get(commit);
    let lacking = parents.length === 0 ? 0 : (added.get(commit) ?? 0);
    const before = parents.map(() => path);
    if (lacking === 0) {
      const change = letter !== undefined && { letter, paths: [path] };
      return { ok: true, value: { ...(change && { change }), before } };
    }
    // The list cannot say of a merge that it may have renamed the file, so what is not known there ends the walk.
    const likeness = isMerge ? GIT_OPTION.detectMoves : moves;
    let change: PathChange | undefined;
    // A branch that was merged is behind more often than what it was merged into, and is the later parent.
    for (let at = parents.length - 1; at >= 0 && lacking > 0; at -= 1) {
      const pair = [parents[at] ?? '', commit] as const;
      const found = await readFormerPath(ask, pair, path, likeness);
      if (!found.ok) {
        return found;
      }
      change = found.value;
      before[at] = change?.paths[0] ?? path;
      lacking -= GAINED.has(change?.letter ?? '') ? 1 : 0;
    }
    // git tells nothing of a merge itself, which only leads to other paths.
    const own = change ?? { letter: ADDED, paths: [path] };
    return { ok: true, value: { ...(!isMerge && { change: own }), before } };
  };
}
