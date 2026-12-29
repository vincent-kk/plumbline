import type { CancellationToken } from 'vscode';

/** Who waits until the blame of a document has an answer again. */
export interface AnswerWait {
  /** Resolves with the answer, when VS Code gives up the question, or when the time is over. */
  wait(uri: string, token: CancellationToken): Promise<void>;
  /** Ends the waits for a document. @returns Whether there was one. */
  end(uri: string): boolean;
}

/**
 * Creates it, with nobody waiting.
 * @param limitMs - The longest wait, in milliseconds.
 */
export function createAnswerWait(limitMs: number): AnswerWait {
  const waiting = new Map<string, Set<() => void>>();
  return {
    wait: async (uri, token) => {
      const { promise, resolve } = Promise.withResolvers<void>();
      const ends = waiting.get(uri) ?? new Set();
      waiting.set(uri, ends.add(resolve));
      const timer = setTimeout(resolve, limitMs);
      const cancelling = token.onCancellationRequested(() => resolve());
      await promise;
      clearTimeout(timer);
      cancelling.dispose();
      ends.delete(resolve);
    },
    end: (uri) => {
      const ends = waiting.get(uri);
      const isWaited = ends !== undefined && ends.size > 0;
      ends?.forEach((end) => end());
      return isWaited;
    },
  };
}
