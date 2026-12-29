import type { OperationName } from '@plumbline/core/features/graph/actions';
import type {
  HostMessage,
  PreviewTold,
  RunEnded,
  StepTold,
} from '#vscode/features/graph/host/types/hostMessage';

/** Gives a message about one operation as one of all of them, which TypeScript cannot see by itself. */
export const operationMessage = <N extends OperationName>(
  message: PreviewTold<N> | StepTold<N> | RunEnded<N>,
): HostMessage => message as HostMessage;
