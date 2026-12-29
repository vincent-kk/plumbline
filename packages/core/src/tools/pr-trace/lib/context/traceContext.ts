import type { CacheStore } from '#core/tools/cache-store';
import type { GitRunner, Sha } from '#core/tools/git';
import type {
  GithubClient,
  RemoteHosts,
  RequestStop,
} from '#core/tools/github';
import type { RepoWorktree } from '#core/tools/repo';
import type { LookupDepth } from '#core/tools/pr-trace/types/lookupDepth';
import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';
import type { PullsLookup } from '../lookup/createPullsLookup';
import type { Pictures } from '../pictures/createPictures';
import type { Reach } from '../reach/createReach';
import type { ReferenceMemory } from '../reach/createReferenceMemory';
import type { LocalRules } from '../rules/createLocalRules';
import type { Pauses } from '../tracer/createPauses';
import type { TraceRecords } from '../records/createRecords';

/** What every job of one tracer shares. */
export interface TraceContext {
  readonly runner: GitRunner;
  readonly store: CacheStore;
  readonly hosts: () => RemoteHosts;
  /** Whether GitHub may be asked without the user's request. */
  readonly mayAsk: () => boolean;
  /** Gives the time in Unix seconds. */
  readonly nowSeconds: () => number;
  readonly lookup: PullsLookup;
  /** Tells which numbers are pull requests. */
  readonly client: Pick<GithubClient, 'pullsByNumber'>;
  readonly rules: LocalRules;
  readonly reach: Reach;
  readonly references: ReferenceMemory;
  readonly records: TraceRecords;
  readonly pauses: Pauses;
  readonly pictures: Pictures;
  /** The default branches GitHub's answers named, by `repositoryName`. */
  readonly defaultBranches: Map<string, string>;
  /**
   * The commits GitHub is being asked about, by `remotePhase`'s key. Each promise tells whether
   * the lookup came to its end, rather than being cancelled.
   */
  readonly asking: Map<string, Promise<boolean>>;
}

/** The work for some commits of one worktree. */
export interface TraceJob {
  readonly wt: RepoWorktree;
  readonly commits: readonly Sha[];
  readonly depth: LookupDepth;
  /** Whether the user asked, so that pauses and missing references do not count. */
  readonly isForced: boolean;
  /** Whether the end of a limit started it; a limit it meets starts no other one. */
  readonly isRepeat: boolean;
  readonly signal: AbortSignal;
  /** Ends its requests: with `signal`, or before they leave once nobody waits for the job. */
  readonly stop: RequestStop;
  /** Says that requests may leave from now on, so that the job is not simply ended. */
  readonly onAsk: () => void;
  /** Updates a record, unless the job was ended: its references may be old by then. */
  readonly update: (commit: Sha, change: Partial<TraceRecord>) => void;
  /** Stops showing a commit as looked up, unless another job still looks it up. */
  readonly settle: (commit: Sha) => void;
}
