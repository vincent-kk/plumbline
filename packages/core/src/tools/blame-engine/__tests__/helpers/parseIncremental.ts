import type { Result } from '#core/tools/git';
import type { BLAME_ERROR } from '../../constants/errorKinds';
import type { FileBlame } from '../../types/fileBlame';
import { createIncrementalReader } from '../../lib/parse/createIncrementalReader';

/**
 * Reads whole `blame --incremental` output strictly (card `bl-3`): each group is a
 * header and header lines ending with `filename`, no content lines appear, the output
 * ends in LF, and the groups' final line ranges cover 1 to `lineCount` exactly once.
 * @returns The table in final line order, or `truncated` when any check fails.
 */
export function parseIncremental(
  output: Uint8Array,
  lineCount: number,
  requested: Uint8Array,
): Result<FileBlame, { kind: typeof BLAME_ERROR.truncated }> {
  const reader = createIncrementalReader(requested);
  reader.push(output);
  return reader.end(lineCount);
}
