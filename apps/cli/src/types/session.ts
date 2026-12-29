import type {
  BlameEngine,
  CommitInfoReader,
} from '@plumbline/core/tools/blame-engine';
import type { GitRunner } from '@plumbline/core/tools/git';
import type { PullTracer } from '@plumbline/core/tools/pr-trace';
import type { RepoLocator, RepoWorktree } from '@plumbline/core/tools/repo';

/** What answers a command; one for a run of the program. */
export interface Session {
  readonly runner: GitRunner;
  readonly locator: RepoLocator;
  readonly engine: BlameEngine;
  readonly commits: CommitInfoReader;
  readonly tracer: PullTracer;
  /** Finds out which remotes of a repository are on GitHub Enterprise. The tracer knows github.com alone before that. */
  learnServers(wt: RepoWorktree): Promise<void>;
  /** Ends all that could keep the program alive. */
  close(): void;
}
