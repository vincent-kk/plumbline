import {
  GitRunError,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '@plumbline/tools/git';

/** A git call whose output is read as it comes. */
export interface EntryCall {
  readonly args: readonly string[];
  readonly stdin?: Uint8Array;
  readonly signal?: AbortSignal;
  /** The character after each entry. */
  readonly separator: string;
}

/**
 * Runs a background call and hands on its output entry by entry, so that a long one is never
 * held whole.
 * @param onEntry - Called with each entry, without its separator.
 * @param onChunk - Called when the entries that came together were handed on.
 * @returns The failure of the call, when it had one.
 */
export async function readEntries(
  runner: GitRunner,
  wt: Worktree,
  { args, stdin, signal, separator }: EntryCall,
  onEntry: (entry: string) => void,
  onChunk?: () => void,
): Promise<Result<undefined, GitError>> {
  const decoder = new TextDecoder();
  const options = { background: true, stdin, signal };
  let rest = '';
  try {
    for await (const chunk of runner.stream(wt, args, options)) {
      const text = rest + decoder.decode(chunk, { stream: true });
      const entries = text.split(separator);
      rest = entries.pop() ?? '';
      entries.forEach(onEntry);
      onChunk?.();
    }
  } catch (error) {
    if (error instanceof GitRunError) {
      return { ok: false, error: error.error };
    }
    throw error;
  }
  return { ok: true, value: undefined };
}
