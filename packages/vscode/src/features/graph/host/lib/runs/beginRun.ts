import type {
  OperationName,
  Operations,
  Preview,
} from '@plumbline/core/features/graph/actions';
import type { HostDeps } from '../../types/hostDeps';
import type { HostAnswer } from '../../types/hostMessage';
import { answerForPage } from './answerForPage';
import { learnGone } from './learnGone';
import type { RepositoryRuns } from './types/repositoryRuns';
import { operationMessage } from './utils/operationMessage';

/**
 * Starts what was previewed and follows it to its end, whatever page shows the repository meanwhile.
 * @param number - That of the preview, which every message about the run carries.
 * @returns Resolves when it has ended, however it did.
 */
export function beginRun<N extends OperationName>(
  {
    actions,
    nextNumber,
    window,
  }: Pick<HostDeps, 'actions' | 'nextNumber' | 'window'>,
  own: RepositoryRuns,
  number: number,
  preview: Preview<N>,
  choice: Operations[N]['choice'],
): Promise<void> {
  const { facts, input, operation, worktree } = preview;
  const { answer: ending, ...controls } = actions.run(preview, choice);
  const run = nextNumber();
  const about = { run, preview: number, operation, input };
  const tellStep = () => {
    const step = controls.step();
    if (step !== undefined) {
      const isLocal = step.kind === 'local';
      own.post?.(
        operationMessage<N>({
          ...{ ...about, kind: 'step', step },
          ...{ canCancel: !isLocal, canForceStop: isLocal },
        }),
      );
    }
  };
  const mine = { number: run, controls, tellStep };
  // Another one that runs already keeps this one out, and must stay in the hands of the user.
  own.running ??= mine;
  controls.onStep(tellStep);
  tellStep();
  const end = (told: HostAnswer<N>) => {
    if (own.running === mine) {
      own.running = undefined;
    }
    learnGone(own.gone, told, { facts, input });
    const typed =
      told.kind === 'needs-input'
        ? told
        : told.kind === 'cancelled'
          ? told.locks
          : undefined;
    if (typed !== undefined) {
      const { command } = typed;
      const terminal = { ...(command !== undefined && { command }) };
      own.ended.set(run, { worktree, terminal });
    }
    const ended = { ...about, kind: 'run-ended', facts, answer: told } as const;
    if (own.post === undefined) {
      own.late.push(operationMessage<N>({ ...ended, isLate: true }));
    } else {
      own.post(operationMessage<N>(ended));
    }
  };
  return ending.then(
    (answer) => end(answerForPage(answer, window)),
    () => end({ kind: 'unknown' }),
  );
}
