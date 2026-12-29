import type { OperationName } from '@plumbline/core/features/graph/actions';
import type { HostMessage } from '../../types/hostMessage';

/** What the buttons for a remote begin. */
const WITH_REMOTE: readonly OperationName[] = ['fetch', 'pull', 'push-branch'];

/**
 * Tells whether a message ends what one of those buttons began before it did anything. Whoever pressed wants to see how the
 * branch stands by now all the same, and no watch tells of a run that was refused, or of a preview without a run.
 */
export function leavesUnread(message: HostMessage): boolean {
  const isLeft =
    message.kind === 'preview'
      ? !('preview' in message)
      : message.kind === 'run-ended' && message.answer.kind === 'refused';
  return (
    isLeft && 'operation' in message && WITH_REMOTE.includes(message.operation)
  );
}
