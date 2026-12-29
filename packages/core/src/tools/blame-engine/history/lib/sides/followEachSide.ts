import {
  GIT_ERROR,
  GIT_OPTION,
  type GitError,
  type GitRunner,
  type Result,
  type RunOptions,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { SAME_CONTENT_MOVES } from '../../constants/historyOptions';
import type { FileChange } from '../../types/history';
import type { Ask } from '../../types/sideWalk';
import { mayMissSide } from './mayMissSide';
import { readEntries } from './readEntries';
import { readPathChanges } from './readPathChanges';
import { walkSides } from './walkSides';

/** The list to be completed. */
interface PlainList {
  /** What `log --follow` of the older git lists. */
  readonly changes: readonly FileChange[];
  /** The list has one commit more than this when there are others. */
  readonly limit: number;
}

/** What `log --follow` lists, and whether a bound of the walk cut it. */
export interface FollowedSides {
  readonly changes: readonly FileChange[];
  readonly isCut: boolean;
}

/**
 * Lists the commits that changed a file as `log --follow` does from git 2.56 on, by calls that an older git has too.
 * @returns At most one commit more than `limit`, newest first, or the failure of the first call that failed. It is the plain
 *   list, after one call, when the file had no other name on any side.
 */
export async function followEachSide(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  head: Sha,
  path: string,
  { changes: plain, limit }: PlainList,
  options: Pick<RunOptions, 'signal' | 'background'>,
): Promise<Result<FollowedSides, GitError>> {
  const ask: Ask = (args) => runner.run(wt, args, options);
  const own = await readPathChanges(ask, head, path);
  if (!own.ok) {
    return own;
  }
  if (!own.value.isMergedIn && !mayMissSide(plain, limit)) {
    return { ok: true, value: { changes: plain, isCut: false } };
  }
  const walkBy = (moves: string) =>
    walkSides(ask, head, [path, own.value], limit + 1, moves);
  const known = await walkBy(GIT_OPTION.detectMoves);
  const isUnsure = !known.ok && known.error.kind === GIT_ERROR.dataNotFetched;
  const walk = isUnsure ? await walkBy(SAME_CONTENT_MOVES) : known;
  if (!walk.ok) {
    return walk;
  }
  const { changes, isCut } = walk.value;
  const entries = await readEntries(ask, changes, isUnsure);
  return entries.ok
    ? { ok: true, value: { changes: entries.value, isCut } }
    : entries;
}
