import type {
  BlameEngine,
  CommitInfoReader,
} from '@plumbline/core/tools/blame-engine';
import type { GitRunner } from '@plumbline/core/tools/git';
import type { PullTracer } from '@plumbline/core/tools/pr-trace';
import type { RepoLocator } from '@plumbline/core/tools/repo';

/** What answers a command; one for a run of the program. */
export interface Session {
  readonly runner: GitRunner;
  readonly locator: RepoLocator;
  readonly engine: BlameEngine;
  readonly commits: CommitInfoReader;
  readonly tracer: PullTracer;
  /** Ends all that could keep the program alive. */
  close(): void;
}
