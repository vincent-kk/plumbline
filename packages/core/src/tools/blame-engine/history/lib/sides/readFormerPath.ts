import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type Result,
  type Sha,
} from '#core/tools/git';
import { FOLLOWED_CHANGE } from '../../constants/sideWalk';
import type { Ask, PathChange } from '../../types/sideWalk';
import { changesFrom } from '../utils/changesFrom';

/**
 * Tells how a path came to a commit from one of its parents, as `log --follow` finds it out for one commit.
 * @param moves - How alike a renamed file has to be.
 * @returns The change with both paths for a file that was renamed or copied; nothing when the path is the same on both sides.
 */
export async function readFormerPath(
  ask: Ask,
  [parent, commit]: readonly [Sha, Sha],
  path: string,
  moves: string,
): Promise<Result<PathChange | undefined, GitError>> {
  const { beforePaths, noExternalDiff, noRelative, nulTerminated } = GIT_OPTION;
  const options = [moves, noExternalDiff, noRelative, nulTerminated];
  const words = [...FOLLOWED_CHANGE, ...options, parent, commit];
  const read = await ask([GIT_SUBCOMMAND.diff, ...words, beforePaths, path]);
  if (!read.ok) {
    return read;
  }
  const fields = Buffer.from(read.value).toString('utf8').split('\0');
  const value = changesFrom(fields, 0).find(
    ({ paths }) => paths.at(-1) === path,
  );
  return { ok: true, value };
}
