import {
  redactSecrets,
  type GitError,
  type Result,
} from '@plumbline/core/tools/git';
import type {
  CheckoutEnd,
  GraphAnswer,
} from '#vscode/extension/types/checkout';
import { CANCELLED } from './cancelled';
import { endOf } from './endOf';

type Refusal = Extract<GraphAnswer, { kind: 'refused' }>;

/**
 * Runs an operation of the graph right after its preview, which the press has confirmed.
 * @param previewed - What the preview gave.
 * @param run - Runs what can be done.
 * @param signal - Ends a wait for a remote; a step that changes the repository goes on to its end.
 */
export async function runPreviewed<P extends { readonly kind: 'preview' }>(
  previewed: Result<P | Refusal, GitError>,
  run: (preview: P) => {
    readonly answer: Promise<GraphAnswer>;
    cancel(): boolean;
  },
  signal: AbortSignal,
): Promise<CheckoutEnd> {
  if (signal.aborted) {
    return CANCELLED;
  }
  if (!previewed.ok) {
    const { error } = previewed;
    const text = 'stderr' in error ? redactSecrets(error.stderr) : '';
    return { kind: 'failed', text };
  }
  const { value } = previewed;
  if (value.kind === 'refused') {
    return endOf(value);
  }
  const running = run(value);
  const stop = () => void running.cancel();
  signal.addEventListener('abort', stop);
  const answer = await running.answer.finally(() =>
    signal.removeEventListener('abort', stop),
  );
  return endOf(answer);
}
