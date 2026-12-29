import type { Sha } from '#core/tools/git';
import { LOOKUP_DEPTH } from '#core/tools/pr-trace/constants/traces';
import type { Placement } from '#core/tools/pr-trace/types/placement';
import { isAnswered } from '../../records/isAnswered';
import { isFinal } from '../../records/isFinal';
import { isSettled } from '../../records/isSettled';
import { localPhase } from './localPhase';
import { placePhase } from './placePhase';
import { remotePhase } from './remotePhase';
import { storePhase } from './storePhase';
import type { TraceContext, TraceJob } from '../../context/traceContext';

/**
 * Traces the commits of a job: the remote, the store, then the local rules and GitHub at the
 * same time, because no local answer is confirmed and GitHub is asked about each one anyway. It
 * ends at the depth of the job. Where only the local rules are left, GitHub is not asked.
 */
export async function runJob(
  context: TraceContext,
  job: TraceJob,
): Promise<void> {
  const { records, nowSeconds } = context;
  const { wt, commits, depth, isForced } = job;
  if (!(await placePhase(context, job)) || job.signal.aborted) {
    return;
  }
  if (depth !== LOOKUP_DEPTH.stored) {
    // The host of an author is known from now on.
    void context.pictures.prepare(wt, commits);
  }
  const groups = new Map<string, { choice: Placement; own: Sha[] }>();
  for (const commit of commits) {
    const record = records.get(wt, commit);
    const { choice } = record;
    if (isFinal(record) && (isForced || record.isSearchOpen !== true)) {
      job.settle(commit);
    } else if (choice !== undefined) {
      const key = JSON.stringify(choice);
      const group = groups.get(key) ?? { choice, own: [] };
      groups.set(key, group);
      group.own.push(commit);
    }
  }
  const trace = async (choice: Placement, own: readonly Sha[]) => {
    const chosen = choice.kind === 'chosen' ? choice : undefined;
    if (chosen !== undefined) {
      await storePhase(context, job, chosen.repository, own);
    }
    own.forEach((commit) => job.update(commit, { isStoreRead: true }));
    if (depth === LOOKUP_DEPTH.stored) {
      return;
    }
    const open = own.filter((commit) => {
      const record = records.get(wt, commit);
      return isForced ? !isFinal(record) : !isSettled(record, nowSeconds());
    });
    const asked = open.filter(
      (commit) =>
        isForced || !isAnswered(records.get(wt, commit), nowSeconds()),
    );
    const isAsked = new Set(asked);
    own.filter((commit) => !isAsked.has(commit)).forEach(job.settle);
    const unruled = open.filter((commit) => !records.get(wt, commit).local);
    await Promise.all([
      unruled.length > 0 && localPhase(context, job, choice, unruled),
      depth === LOOKUP_DEPTH.github &&
        chosen !== undefined &&
        asked.length > 0 &&
        remotePhase(context, job, chosen, asked),
    ]);
  };
  await Promise.all(
    [...groups.values()].map(({ choice, own }) => trace(choice, own)),
  );
}
