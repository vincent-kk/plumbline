import { createLandingSearch } from '@plumbline/tools/pr-trace';
import type { Result } from '@plumbline/tools/git';
import { readCutCommits } from '@plumbline/tools/repo';
import { COMMITS_MAX } from '../../constants/limits';
import type { LandedAnswer, LandedCommit } from '../../types/answers';
import type { LandedCommand } from '../../types/command';
import type { Session } from '../../types/session';
import { findWorktree } from '../commits/findWorktree';
import { readRevision } from '../commits/readRevision';
import { readRevisions } from '../commits/readRevisions';
import { toldCommit } from '../commits/toldCommit';
import { failureOf } from '../failures/failureOf';
import { lookUpPulls } from '../pulls/lookUpPulls';
import { pullAnswer } from '../pulls/pullAnswer';
import { isWayInDoubt } from './isWayInDoubt';

/**
 * Finds the merges by which commits came into a branch.
 * @param folder - A folder of the repository.
 * @returns The answer, or a sentence that says why there is none.
 */
export async function readLanded(
  session: Session,
  { into, revisions }: LandedCommand,
  folder: string,
): Promise<Result<LandedAnswer, string>> {
  const found = await findWorktree(session, folder);
  if (!found.ok) return found;
  const worktree = found.value;
  const base = await readRevision(session, worktree, into);
  if (!base.ok) return base;
  const named = await readRevisions(session, worktree, revisions);
  if (!named.ok) return named;
  const { ids: all } = named.value;
  const ids = all.slice(0, COMMITS_MAX);
  const search = createLandingSearch(session.runner);
  const [infos, pulls, landings] = await Promise.all([
    session.commits.read(worktree, ids),
    lookUpPulls(session, worktree, ids),
    Promise.all(
      ids.map((commit) => search(worktree, { commit, base: base.value })),
    ),
  ]);
  if (!infos.ok) return { ok: false, error: failureOf(infos.error) };
  const commits: LandedCommit[] = [];
  for (const [at, id] of ids.entries()) {
    const landing = landings[at]!;
    if (!landing.ok) return { ok: false, error: failureOf(landing.error) };
    commits.push({
      ...toldCommit(id, infos.value.get(id)),
      ...landing.value,
      pull: pulls.get(id) ?? pullAnswer(undefined),
    });
  }
  const cut = await readCutCommits(worktree);
  let { isShallow } = named.value;
  for (const commit of commits) {
    if (isShallow) break;
    isShallow = await isWayInDoubt(session, worktree, commit, cut);
  }
  return {
    ok: true,
    value: {
      ...{ into, commits, isCut: ids.length < all.length },
      isShallow,
    },
  };
}
