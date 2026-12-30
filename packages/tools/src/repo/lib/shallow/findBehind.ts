import type { GitError, GitRunner, Result, Sha } from '#tools/git';
import type { RepoWorktree } from '../../types/repoWorktree';
import { listTimed, type TimedCommit } from './listTimed';

/** Lists only what has no parent. A commit at which a shallow clone ends has none that git tells of. */
const WITHOUT_PARENT = '--max-parents=0';

/**
 * Finds those of some commits, which git does not find in the history of `base`, that can be in it behind an end of the clone. One
 * can only when it is neither newer than an end that `base` reaches nor built on that end.
 * @param commits - None before one that it is built on.
 * @param from.base - What the history begins at, in words of `log`.
 * @param from.cut - Where the clone ends.
 * @param most - It looks no further once it has so many.
 */
export async function findBehind(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  commits: readonly TimedCommit[],
  from: { readonly base: readonly string[]; readonly cut: ReadonlySet<Sha> },
  most: number,
  signal?: AbortSignal,
): Promise<Result<readonly Sha[], GitError>> {
  const { base, cut } = from;
  const roots = await listTimed(runner, wt, [WITHOUT_PARENT, ...base], signal);
  if (!roots.ok) {
    return roots;
  }
  const ends = roots.value.filter(({ id }) => cut.has(id));
  const behind: Sha[] = [];
  /** When those were made that are built on every end which is not older than they are. */
  const sure = new Map<Sha, number>();
  for (const { id, parents, time } of commits) {
    const newer = ends.filter((end) => end.time >= time);
    if (newer.length === 0) {
      continue;
    }
    // What is built on a sure one, and is no older, has no other end to be behind of.
    if (!parents.some((parent) => (sure.get(parent) ?? Infinity) <= time)) {
      const below = await listTimed(runner, wt, [WITHOUT_PARENT, id], signal);
      if (!below.ok) {
        return below;
      }
      const reached = new Set(below.value.map((root) => root.id));
      if (newer.some((end) => !reached.has(end.id))) {
        behind.push(id);
        if (behind.length >= most) {
          break;
        }
        continue;
      }
    }
    sure.set(id, time);
  }
  return { ok: true, value: behind };
}
