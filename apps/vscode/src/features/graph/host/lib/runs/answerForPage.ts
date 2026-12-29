import type {
  Answer,
  OperationName,
  TypedCommand,
} from '@plumbline/core/features/graph/actions';
import { LIMITS } from '../../constants/limits';
import type { HostAnswer } from '../../types/hostMessage';
import type { HostDeps } from '../../types/hostDeps';
import { shellCommand } from './shellCommand';

/** Makes of an answer what the page is told: the end of a long output, and each command for one shell. */
export function answerForPage<N extends OperationName>(
  answer: Answer<N>,
  { kind, shell }: Pick<HostDeps['window'], 'kind' | 'shell'>,
): HostAnswer<N> {
  const commandOf = (typed: TypedCommand) => {
    const command = shellCommand(typed, shell(), kind);
    return command === undefined ? {} : { command };
  };
  if (answer.kind === 'needs-input') {
    const { command, text, ...rest } = answer;
    return {
      ...{ ...rest, text: text.slice(-LIMITS.outputMax) },
      ...commandOf(command),
    };
  }
  if (answer.kind === 'cancelled') {
    const { locks, text, ...rest } = answer;
    return {
      ...{ ...rest, text: text.slice(-LIMITS.outputMax) },
      ...(locks && {
        locks: { files: locks.files, ...commandOf(locks.command) },
      }),
    };
  }
  return 'text' in answer && answer.text !== undefined
    ? { ...answer, text: answer.text.slice(-LIMITS.outputMax) }
    : answer;
}
