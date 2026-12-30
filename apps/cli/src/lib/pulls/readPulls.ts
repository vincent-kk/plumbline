import type { Result } from '@plumbline/tools/git';
import { COMMITS_MAX } from '../../constants/limits';
import type { PullsAnswer } from '../../types/answers';
import type { PullsCommand } from '../../types/command';
import type { Session } from '../../types/session';
import { findWorktree } from '../commits/findWorktree';
import { readRevisions } from '../commits/readRevisions';
import { toldCommit } from '../commits/toldCommit';
import { failureOf } from '../failures/failureOf';
import { groupByPull } from './groupByPull';
import { lookUpPulls } from './lookUpPulls';

/**
 * Finds the pull requests of commits and ranges.
 * @param folder - A folder of the repository.
 * @returns The answer, or a sentence that says why there is none.
 */
export async function readPulls(
  session: Session,
  { revisions }: PullsCommand,
  folder: string,
): Promise<Result<PullsAnswer, string>> {
  const found = await findWorktree(session, folder);
  if (!found.ok) return found;
  const worktree = found.value;
  const named = await readRevisions(session, worktree, revisions);
  if (!named.ok) return named;
  const { ids: all, isShallow } = named.value;
  const ids = all.slice(0, COMMITS_MAX);
  const [infos, pulls] = await Promise.all([
    session.commits.read(worktree, ids),
    lookUpPulls(session, worktree, ids),
  ]);
  if (!infos.ok) return { ok: false, error: failureOf(infos.error) };
  return {
    ok: true,
    value: {
      groups: groupByPull(
        ids.map((id) => toldCommit(id, infos.value.get(id))),
        pulls,
      ),
      isCut: ids.length < all.length,
      isShallow,
    },
  };
}
