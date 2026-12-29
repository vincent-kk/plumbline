import {
  GIT_ERROR,
  GitRunError,
  redactSecrets,
  type GitRunner,
} from '@plumbline/tools/git';
import type { Answer } from '../../types/answer';
import type { Preview } from '../../types/graphActions';
import type { OperationSpec } from '../../types/operationSpec';
import type { OperationName, Operations } from '../../types/operations';
import type { StateBefore } from '../../types/stateBefore';
import type { StepName } from '../../types/stepName';
import { typedCommand } from '../command/typedCommand';
import { createFactReader } from '../facts/createFactReader';
import { Refused } from './refuse';
import { HandedOver, Unfinished } from './runEnds';
import { unfinishedAnswer } from './unfinishedAnswer';

/** A run that ended with an error. */
export interface EndedRun<N extends OperationName> {
  readonly runner: GitRunner;
  readonly spec: OperationSpec<N>;
  readonly preview: Preview<N>;
  readonly choice: Operations[N]['choice'];
  readonly finished: readonly StepName[];
  /** What was there before it. */
  readonly before: StateBefore;
}

/**
 * Turns what ended a run into its answer.
 * @throws The error itself when it is a defect and no end of a run.
 */
export async function answerOf<N extends OperationName>(
  error: unknown,
  { runner, spec, preview, choice, finished, before }: EndedRun<N>,
): Promise<Answer<N>> {
  const { worktree, input } = preview;
  if (error instanceof Refused) {
    return error.refusal;
  }
  if (error instanceof HandedOver) {
    const command = typedCommand(error.typed);
    const why = 'setting';
    return { kind: 'needs-input', why, command, text: '', finished };
  }
  if (error instanceof Unfinished) {
    const answer = await unfinishedAnswer(
      ...([runner, worktree, error.step, before] as const),
    );
    if (answer.kind !== 'failed' || spec.switched === undefined) {
      return answer;
    }
    const { head } = await createFactReader(runner, worktree).refs();
    const done = spec.switched(head, { input, choice });
    return done === undefined
      ? answer
      : { kind: 'done', done, text: answer.text };
  }
  if (error instanceof GitRunError) {
    const { error: failure } = error;
    const text = 'stderr' in failure ? redactSecrets(failure.stderr) : '';
    return failure.kind === GIT_ERROR.cancelled
      ? { kind: 'cancelled', isForced: false, text, finished }
      : { kind: 'failed', text, finished };
  }
  throw error;
}
