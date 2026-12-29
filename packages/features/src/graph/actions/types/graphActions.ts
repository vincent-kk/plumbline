import type { GraphHead } from '#features/graph/data';
import type { GitError, Result, Sha } from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import type { Answer, Refusal } from './answer';
import type { Issued } from './issued';
import type { OperationName, Operations } from './operations';
import type { StepName } from './stepName';

/** What a confirmation tells, and the only thing a run can be started with, once. */
export interface Preview<
  N extends OperationName = OperationName,
> extends Issued {
  readonly kind: 'preview';
  readonly operation: N;
  readonly worktree: RepoWorktree;
  readonly input: Operations[N]['input'];
  /** Read again and compared before the run. */
  readonly facts: Operations[N]['facts'];
}

/** One step of a run. */
export interface RunningStep {
  readonly name: StepName;
  /** It talks to a remote, changes this repository, or only makes objects. */
  readonly kind: 'network' | 'local' | 'compute';
}

/** A run. */
export interface Running<N extends OperationName = OperationName> {
  /**
   * Rejects only when the repository cannot be read any more after the run, as when its folder is gone, or
   * for a defect.
   */
  readonly answer: Promise<Answer<N>>;
  /** The step that runs now. */
  step(): RunningStep | undefined;
  /**
   * Hears of every new step.
   * @returns What ends the listening.
   */
  onStep(listener: (step: RunningStep) => void): { dispose(): void };
  /** Ends the run, unless a local step runs. @returns Whether it was heard. */
  cancel(): boolean;
  /**
   * Stops a local step, for a hook that never ends.
   * @param step - Its name; another one that runs by then goes on.
   * @returns Whether it was heard.
   */
  forceStop(step: string): boolean;
}

/** The last rewrite of a repository, which can be taken back while the branch is where it left it. */
export interface DoneRewrite {
  /** The whole name of the branch. */
  readonly ref: string;
  readonly before: Sha;
  readonly after: Sha;
  /** Whether commits were joined, and not only moved. */
  readonly hasJoined: boolean;
}

/** Changes repositories for the user. */
export interface GraphActions {
  /**
   * Reads what a confirmation has to tell. It changes nothing.
   * @returns The preview, why nothing can be done whatever is chosen, or the failure of a read.
   */
  preview<N extends OperationName>(
    worktree: RepoWorktree,
    operation: N,
    input: Operations[N]['input'],
    signal?: AbortSignal,
  ): Promise<Result<Preview<N> | Refusal, GitError>>;
  /**
   * Does what was previewed.
   * @throws TypeError for a preview that is not from here or was run before.
   */
  run<N extends OperationName>(
    preview: Preview<N>,
    choice: Operations[N]['choice'],
  ): Running<N>;
  /**
   * Gives the last rewrite in this window while it can be taken back.
   * @param head - What is checked out; nothing is given when the rewrite did not leave it so.
   */
  lastRewrite(
    worktree: Pick<RepoWorktree, 'commonDir'>,
    head: GraphHead,
  ): DoneRewrite | undefined;
}
