import type { Running } from '@plumbline/core/features/graph/actions';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { HostMessage } from '#vscode/features/graph/host/types/hostMessage';
import type { GoneBranches } from '../learnGone';

/** A run that goes on. */
export interface RunningNow {
  readonly number: number;
  readonly controls: Omit<Running, 'answer'>;
  /** Tells the page the step that it is at. */
  tellStep(): void;
}

/** A run that ended, for what can be done with its answer. */
export interface EndedRun {
  readonly worktree: RepoWorktree;
  /** A terminal has to go on; without a command when the shell cannot be given it. */
  readonly terminal: { readonly command?: string };
}

/** What is known of the operations of one repository, whether a page shows it or not. */
export interface RepositoryRuns {
  running?: RunningNow | undefined;
  /**
   * Those that a terminal has to go on with, by their numbers: an outcome stays on the page
   * after others, with its buttons.
   */
  readonly ended: Map<number, EndedRun>;
  /** What pulls and fetches of this window found out. It is written nowhere: a later one finds it again. */
  readonly gone: GoneBranches;
  /** What ended while no page showed the repository. */
  late: HostMessage[];
  /** The page that shows it. */
  post?: ((message: HostMessage) => void) | undefined;
}
