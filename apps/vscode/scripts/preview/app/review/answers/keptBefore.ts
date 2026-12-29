import type { UnsentOperation } from '#vscode/features/pull-request/host/types/unsent';
import type { ReviewCase } from '../reviewCase';

/**
 * Makes up what is kept of a pull request before a scene begins.
 * @param commit - The commit that is read.
 * @param now - In Unix seconds.
 */
export function keptBefore(
  { commented, sending }: Pick<ReviewCase, 'commented' | 'sending'>,
  commit: string,
  now: number,
): readonly UnsentOperation[] {
  const attempt: UnsentOperation = {
    ...{ op: 'attempt', id: 'other', at: now, commit },
    ...{ verdict: 'comment', body: 'Higher', comments: [] },
  };
  return [
    ...(commented
      ? [{ op: 'comment', id: 'first', commit, ...commented } as const]
      : []),
    ...(sending === 'waits' ? [attempt] : []),
  ];
}
