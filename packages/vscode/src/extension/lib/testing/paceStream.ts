import type { GitRunner } from '@plumbline/core/tools/git';
import { pacedChunks, type StreamPace } from './utils/pacedChunks';

/**
 * Wraps a runner so its streamed output arrives at a test's pace; `run` is unchanged.
 * Only `ExtensionMode.Test` wires it, for the window test of a slow file.
 * @param pace - The current pace, read for every chunk.
 */
export function paceStream(
  runner: GitRunner,
  pace: () => StreamPace,
): GitRunner {
  return {
    ...runner,
    stream: (wt, args, options) =>
      pacedChunks(runner.stream(wt, args, options), pace),
  };
}
