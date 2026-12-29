import type { Sha } from '#core/tools/git';
import { chooseRemote } from '#core/tools/github';
import type { Placement } from '#core/tools/pr-trace/types/placement';
import { placeCommits } from '../../remote/placeCommits';
import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';
import { isPermanent } from '../../records/isPermanent';
import { isOnNoRemote } from '../../records/isOnNoRemote';
import { placedAt } from '../../records/placedAt';
import { failJob } from './failJob';
import { findStoredPulls } from './findStoredPulls';
import type { TraceContext, TraceJob } from '../../context/traceContext';

/**
 * Finds the remote to ask for each commit that has none yet, and for the user's request also
 * for one that has: its address may have changed. For such a request a commit without a
 * remote goes to the one the addresses alone name, unless its pull request is stored.
 * @returns Whether git answered; without an answer to the second question the commit is
 *   treated as one nobody is asked about.
 */
export async function placePhase(
  context: TraceContext,
  job: TraceJob,
): Promise<boolean> {
  const { runner, reach, hosts, records } = context;
  const { wt, commits, signal, update } = job;
  const isOpen = (record: TraceRecord) =>
    !record.isPlaced && !isPermanent(record);
  const open = commits.filter(
    (commit) => job.isForced || isOpen(records.get(wt, commit)),
  );
  if (open.length > 0) {
    await context.references.note(wt, signal);
    const placed = await placeCommits(
      { runner, reach, wt, hosts: hosts() },
      open,
      signal,
    );
    if (!placed.ok) {
      failJob(context, job, open);
      return false;
    }
    const gone = placed.value.flatMap(({ choice, commits: own }) =>
      isOnNoRemote(choice) ? own : [],
    );
    const stored =
      gone.length === 0 ? undefined : await findStoredPulls(context, job, gone);
    const changeOf = (commit: Sha, choice: Placement) => {
      const found = stored?.get(commit);
      return found?.github === undefined
        ? { ...placedAt(records.get(wt, commit), choice), ...found }
        : found;
    };
    placed.value.forEach(({ choice, commits: own }) =>
      own.forEach((commit) => update(commit, changeOf(commit, choice))),
    );
  }
  const unplaced = commits.filter(
    (commit) => records.get(wt, commit).choice?.kind === 'none',
  );
  if (job.isForced && unplaced.length > 0) {
    const choice = await chooseRemote(runner, wt, hosts(), signal);
    if (choice.ok && choice.value.kind === 'chosen') {
      const chosen = { choice: choice.value, isForUser: true };
      unplaced.forEach((commit) => update(commit, chosen));
    }
  }
  return true;
}
