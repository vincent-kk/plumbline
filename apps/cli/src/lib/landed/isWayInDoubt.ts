import type { Sha } from '@plumbline/tools/git';
import { listCommits, type RepoWorktree } from '@plumbline/tools/repo';
import type { LandedCommit } from '../../types/answers';
import type { Session } from '../../types/session';

/**
 * Tells whether the end of a shallow clone can make the way of a commit wrong. A merge is known to have brought the commit only when the
 * branch before it is whole: else the commit can have been there already, behind the end.
 * @param cut - The commits at which the clone ends; none for a whole repository.
 * @returns Whether it can, also when git gave no answer about a merge.
 */
export async function isWayInDoubt(
  { runner }: Pick<Session, 'runner'>,
  wt: RepoWorktree,
  { id, merges, way }: Pick<LandedCommit, 'id' | 'merges' | 'way'>,
  cut: ReadonlySet<Sha>,
): Promise<boolean> {
  if (cut.size === 0) return false;
  if (way === 'absent') return true;
  for (const merge of merges) {
    const before = await listCommits(runner, wt, {
      ...{ base: id, head: `${merge.id}^1` },
    });
    if (!before.ok || before.value.some((one) => cut.has(one.id))) return true;
  }
  return false;
}
