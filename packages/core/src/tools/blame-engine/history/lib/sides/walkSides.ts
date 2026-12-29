import type { GitError, Result, Sha } from '#core/tools/git';
import { WALK_CALLS_MAX } from '../../constants/sideWalk';
import type { Ask, PathChange, PathChanges } from '../../types/sideWalk';
import { createPathReader } from './createPathReader';
import { readLineages } from './readLineages';

/** The commits that changed the file, newest first. */
export interface SideWalk {
  readonly changes: readonly (readonly [Sha, PathChange])[];
  /** Whether the walk ended at a bound of its own: what it found is whole up to there, and there may be more. */
  readonly isCut: boolean;
}

/**
 * Goes back from `head` through all commits with the path of the file in each, so that each side of a merge has its own.
 * Where the sides meet again under two paths, the one that was handed on last counts, as git does it.
 * @param first - The path that the file has in `head`, and what the commits did to it.
 * @param most - The number of changes after which it ends.
 * @param moves - How alike a renamed file has to be.
 */
export async function walkSides(
  run: Ask,
  head: Sha,
  first: readonly [path: string, changes: PathChanges],
  most: number,
  moves: string,
): Promise<Result<SideWalk, GitError>> {
  let calls = 0;
  const ask: Ask = (args) => {
    calls += 1;
    return run(args);
  };
  const read = await readLineages(ask, head);
  if (!read.ok) {
    return read;
  }
  const { lineages, isCut } = read.value;
  const stepOf = createPathReader(ask, head, moves, first);
  const paths = new Map<Sha, string>([[head, first[0]]]);
  const changes: (readonly [Sha, PathChange])[] = [];
  for (const lineage of lineages) {
    const [commit, ...parents] = lineage;
    const own = paths.get(commit);
    paths.delete(commit);
    if (own === undefined) {
      continue;
    }
    if (calls >= WALK_CALLS_MAX) {
      return { ok: true, value: { changes, isCut: true } };
    }
    const step = await stepOf(lineage, own);
    if (!step.ok) {
      return step;
    }
    const { before, change } = step.value;
    parents.forEach((parent, at) => paths.set(parent, before[at] ?? own));
    if (change !== undefined) {
      changes.push([commit, change]);
    }
    if (changes.length >= most) {
      return { ok: true, value: { changes, isCut: false } };
    }
  }
  return { ok: true, value: { changes, isCut } };
}
