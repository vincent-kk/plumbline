/** Parses a line; nothing for an empty one, or one that was cut while it was written. */
function parseLine(line: string): readonly unknown[] {
  try {
    return [JSON.parse(line)];
  } catch {
    return [];
  }
}

/**
 * Parses a file with a value on each line.
 * @returns The values, and whether every line but the empty ones had one.
 */
export function parseLines(written: string) {
  const lines = written.split('\n').filter((line) => line !== '');
  const values = lines.flatMap(parseLine);
  return { values, isWhole: values.length === lines.length };
}
