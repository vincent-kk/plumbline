import type { Sha } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { LOOKUP_STATE } from '#core/tools/pr-trace/constants/traces';
import type { TraceJob } from '../../context/traceContext';
import type { TraceRecords } from '../../records/createRecords';

/** A running job and the way to end it. */
export interface RunningJob extends TraceJob {
  readonly controller: AbortController;
  /** Ends what has not left yet; aborted once nobody waits for the job. */
  readonly unsent: AbortController;
  /** Whether requests may have left. */
  readonly mayHaveAsked: () => boolean;
}

/** The jobs that run. */
export interface Jobs {
  add(job: RunningJob): void;
  all(): readonly RunningJob[];
  of(wt: Pick<RepoWorktree, 'gitDir'>): readonly RunningJob[];
  /** Stops showing a commit of a job as looked up, unless another job still looks it up. */
  settle(job: Pick<TraceJob, 'wt' | 'signal'>, commit: Sha): void;
  /**
   * Waits until no job works on any of these commits, nor one that takes the place of a job that ended.
   * @returns A promise that never rejects.
   */
  settled(
    wt: Pick<RepoWorktree, 'gitDir'>,
    commits: readonly Sha[],
  ): Promise<void>;
  /** Ends a job with all that it does. */
  end(job: RunningJob): void;
  /** Ends a job nobody waits for, but for the requests that are on their way. */
  leave(job: RunningJob): void;
}

/** Creates the set of them, empty. */
export function createJobs(
  records: Pick<TraceRecords, 'get' | 'update'>,
): Jobs {
  const jobs = new Set<RunningJob>();
  /** What to call when the next job ends. */
  const waiting = new Set<() => void>();
  const of: Jobs['of'] = ({ gitDir }) =>
    [...jobs].filter((job) => job.wt.gitDir === gitDir);
  const settle: Jobs['settle'] = ({ signal, wt }, commit) => {
    const isElsewhere = of(wt).some(
      (other) => other.signal !== signal && other.commits.includes(commit),
    );
    if (
      !isElsewhere &&
      records.get(wt, commit).state === LOOKUP_STATE.lookingUp
    ) {
      records.update(wt, commit, { state: undefined });
    }
  };
  const end: Jobs['end'] = (job) => {
    job.controller.abort();
    if (jobs.delete(job)) {
      job.commits.forEach((commit) => settle(job, commit));
      waiting.forEach((goOn) => goOn());
      waiting.clear();
    }
  };
  const settled: Jobs['settled'] = async (wt, commits) => {
    const isBusy = () =>
      of(wt).some((job) =>
        job.commits.some((commit) => commits.includes(commit)),
      );
    // Whoever ends a job may start the next one in the same turn, so it is looked again after each.
    while (isBusy()) {
      await new Promise<void>((goOn) => waiting.add(goOn));
    }
  };
  return {
    add: (job) => void jobs.add(job),
    all: () => [...jobs],
    ...{ of, settle, settled, end },
    leave: (job) => {
      if (job.mayHaveAsked()) {
        job.unsent.abort();
      } else {
        end(job);
      }
    },
  };
}
