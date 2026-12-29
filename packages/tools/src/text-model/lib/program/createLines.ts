import type { Readable } from 'node:stream';
import { LINE_MAX } from '../../constants/limits';

/** An object of which nothing is known. */
export type Fields = Readonly<Partial<Record<string, unknown>>>;

/** Takes a value for an object, and an empty one for anything else. */
export const fieldsOf = (value: unknown): Fields =>
  typeof value === 'object' && value !== null ? { ...value } : {};

/** Reads one line, which need not be for us. */
function parseLine(line: string): Fields | undefined {
  try {
    return fieldsOf(JSON.parse(line));
  } catch {
    return undefined;
  }
}

/**
 * Reads the objects that a program writes, one on each line.
 * @param onTooLong - Called when a line does not end within `LINE_MAX`. Nothing is read after it.
 * @returns Gives the next one, in their order and also when it came before it was asked for.
 */
export function createLines(
  output: Readable,
  onTooLong: () => void,
): () => Promise<Fields> {
  const come: Fields[] = [];
  const waiting: ((said: Fields) => void)[] = [];
  const take = (line: string) => {
    const said = parseLine(line);
    if (said !== undefined) {
      const first = waiting.shift();
      if (first === undefined) {
        come.push(said);
      } else {
        first(said);
      }
    }
  };
  // Only this letter ends a line. `node:readline` also ends one at others that JSON leaves as they are, as U+2028.
  let rest = '';
  output.setEncoding('utf8').on('data', (more: string) => {
    const lines = more.split('\n');
    lines[0] = rest + (lines[0] ?? '');
    rest = lines.pop() ?? '';
    lines.forEach(take);
    if (rest.length > LINE_MAX) {
      rest = '';
      output.destroy();
      onTooLong();
    }
  });
  return () => {
    const said = come.shift();
    return said === undefined
      ? new Promise((resolve) => waiting.push(resolve))
      : Promise.resolve(said);
  };
}
