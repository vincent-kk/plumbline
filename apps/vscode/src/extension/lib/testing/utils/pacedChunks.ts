/** How a test slows streamed git output: slices of `sliceBytes`, one every `delayMs`. */
export interface StreamPace {
  readonly delayMs: number;
  readonly sliceBytes: number;
}

/**
 * Yields `chunks` again in slices of the current pace's size, waiting the pace's delay
 * before each; a delay of 0 passes the chunks through. Stopping the iteration stops the
 * source, and with it git.
 * @param pace - Read for every chunk, so a test may change it between blames.
 */
export async function* pacedChunks(
  chunks: AsyncIterable<Uint8Array>,
  pace: () => StreamPace,
): AsyncIterable<Uint8Array> {
  for await (const chunk of chunks) {
    const { delayMs, sliceBytes } = pace();
    if (delayMs <= 0) {
      yield chunk;
      continue;
    }
    for (let at = 0; at < chunk.length; at += sliceBytes) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      yield chunk.subarray(at, at + sliceBytes);
    }
  }
}
