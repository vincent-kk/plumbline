import type { GitRunner, GitWriter, WriteOne } from '@plumbline/tools/git';
import type { ChangeGate } from '@plumbline/tools/repo';
import type { Answer } from '../../types/answer';
import type { Preview } from '../../types/graphActions';
import type { OperationSpec } from '../../types/operationSpec';
import type { OperationName, Operations } from '../../types/operations';
import type { StateBefore } from '../../types/stateBefore';
import type { StepName } from '../../types/stepName';
import { createFactReader } from '../facts/createFactReader';
import { answerOf } from './answerOf';
import type { RunControl } from './createRunning';
import { createStepRunner } from './createStepRunner';
import { readFacts } from './readFacts';

/** What operations stand on. */
export interface OperationDeps {
  /** Reads, in background calls. */
  readonly runner: GitRunner;
  readonly writer: GitWriter;
  /** Tells the views once, when an operation has ended. */
  readonly gate: Pick<ChangeGate, 'hold'>;
}

/**
 * Does what was previewed, while the repository is held, unless something is not so any more. The
 * answer comes after the views were told.
 */
export async function runOperation<N extends OperationName>(
  { runner, writer, gate }: OperationDeps,
  spec: OperationSpec<N>,
  preview: Preview<N>,
  choice: Operations[N]['choice'],
  control: RunControl,
): Promise<Answer<N>> {
  const { worktree, input, facts } = preview;
  const finished: StepName[] = [];
  // The facts tell already what git is in the middle of.
  let before: StateBefore = facts;
  const run = async (write: WriteOne): Promise<Answer<N>> => {
    try {
      const read = createFactReader(runner, worktree, control.cancelled);
      const now = await readFacts(spec, read, input);
      if (JSON.stringify(now) !== JSON.stringify(facts)) {
        return { kind: 'refused', reason: 'changed' };
      }
      if (spec.canConflict) {
        before = { ...before, conflicted: await read.conflicted() };
      }
      const steps = createStepRunner({
        ...{ runner, worktree, write, control, finished, before },
        read,
        head: facts.head,
      });
      const done = await spec.run(steps, { input, facts, choice });
      return { kind: 'done', done };
    } catch (error) {
      const about = { runner, spec, preview, choice, finished, before };
      return answerOf(error, about);
    }
  };
  const held = await writer.hold(worktree, async (write) => {
    // Inside, since an operation that is not let in must not open what another one closed.
    const release = gate.hold(worktree.commonDir);
    let isChanged = true;
    try {
      const answer = await run(write);
      isChanged = answer.kind !== 'refused' || finished.length > 0;
      return answer;
    } finally {
      await release(isChanged);
    }
  });
  return held.held ? held.value : { kind: 'refused', reason: 'busy' };
}
