import { createLandingSearch } from '@plumbline/core/tools/pr-trace';
import type { Result } from '@plumbline/core/tools/git';
import type { LandedAnswer, LandedCommit } from '../../types/answers';
import type { LandedCommand } from '../../types/command';
import type { Session } from '../../types/session';
import { findWorktree } from '../commits/findWorktree';
import { readRevision } from '../commits/readRevision';
import { readRevisions } from '../commits/readRevisions';
import { toldCommit } from '../commits/toldCommit';
import { failureOf } from '../failures/failureOf';
import { lookUpPulls } from '../pulls/lookUpPulls';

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
  if (!found.ok) {
    return found;
  }
  const worktree = found.value;
  const base = await readRevision(session, worktree, into);
  if (!base.ok) {
    return base;
  }
  const ids = await readRevisions(session, worktree, revisions);
  if (!ids.ok) {
    return ids;
  }
  const search = createLandingSearch(session.runner);
  const [infos, pulls, landings] = await Promise.all([
    session.commits.read(worktree, ids.value),
    lookUpPulls(session, worktree, ids.value),
    Promise.all(
      ids.value.map((commit) => search(worktree, { commit, base: base.value })),
    ),
  ]);
  if (!infos.ok) {
    return { ok: false, error: failureOf(infos.error) };
  }
  const commits: LandedCommit[] = [];
  for (const [at, id] of ids.value.entries()) {
    const landing = landings[at]!;
    if (!landing.ok) {
      return { ok: false, error: failureOf(landing.error) };
    }
    commits.push({
      ...toldCommit(id, infos.value.get(id)),
      ...landing.value,
      pull: pulls.get(id) ?? { certainty: 'unknown' },
    });
  }
  return { ok: true, value: { into, commits } };
}
