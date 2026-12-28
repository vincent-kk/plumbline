/**
 * Splits git output at LF only; CR stays in the line (card `bl-3`).
 * @returns The lines without their LF, or `undefined` when bytes follow the last LF,
 *   which is what a cut inside a line leaves.
 */
export function splitLines(output: Uint8Array): Buffer[] | undefined {
  const bytes = Buffer.from(output);
  const lines: Buffer[] = [];
  let start = 0;
  for (
    let end = bytes.indexOf(0x0a);
    end !== -1;
    end = bytes.indexOf(0x0a, start)
  ) {
    lines.push(bytes.subarray(start, end));
    start = end + 1;
  }
  return start === bytes.length ? lines : undefined;
}
