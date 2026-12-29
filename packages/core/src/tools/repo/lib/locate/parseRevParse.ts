import { splitLines } from '#core/tools/git';

/** The four answers of the discovery `rev-parse` call. */
export interface RevParseAnswer {
  readonly root: string;
  readonly gitDir: string;
  readonly commonDir: string;
  /** The folder's path from the top level, ending in `/`, or empty at the top level. */
  readonly prefix: Uint8Array;
}

/**
 * Reads the output of `rev-parse --path-format=absolute --show-toplevel --git-dir
 * --git-common-dir --show-prefix`: four lines, each ending in LF.
 * @param output - git's standard output.
 * @returns The answers, or `undefined` when the output does not have exactly four
 *   lines, as when a folder name holds a line feed.
 */
export function parseRevParse(output: Uint8Array): RevParseAnswer | undefined {
  const lines = splitLines(output);
  if (lines?.length !== 4) {
    return undefined;
  }
  const [
    root = Buffer.alloc(0),
    gitDir = Buffer.alloc(0),
    commonDir = Buffer.alloc(0),
    prefix = Buffer.alloc(0),
  ] = lines;
  return {
    root: root.toString(),
    gitDir: gitDir.toString(),
    commonDir: commonDir.toString(),
    prefix: Uint8Array.from(prefix),
  };
}
