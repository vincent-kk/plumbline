import type { Readable } from 'node:stream';
import { GIT_ERROR } from '../../constants/errorKinds';
import { UNNAMED_STREAM_ERROR } from '../../constants/processEnds';
import type { GitError } from '../../types/gitError';
import type { Result } from '../../types/result';

/**
 * Reads a process's standard output to the end (card `git-6`): a failure of the stream
 * itself is a result, not an exception, so the caller can stop git and free its slot.
 *
 * @param stdout - The output stream.
 * @returns Everything it produced, or `output-failed` with the stream's error code
 *   (`EIO` when the error has none).
 */
export async function readOutput(
  stdout: Readable,
): Promise<Result<Uint8Array, GitError>> {
  const chunks: Buffer[] = [];
  try {
    for await (const chunk of stdout) {
      chunks.push(chunk as Buffer);
    }
  } catch (error) {
    return {
      ok: false,
      error: {
        kind: GIT_ERROR.outputFailed,
        code: (error as NodeJS.ErrnoException).code ?? UNNAMED_STREAM_ERROR,
      },
    };
  }
  return { ok: true, value: Buffer.concat(chunks) };
}
