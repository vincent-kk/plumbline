import type { Result } from '#core/tools/git';
import { BLAME_ERROR } from '../../constants/errorKinds';
import type { BlameGroup, FileBlame } from '../../types/fileBlame';
import {
  stepIncremental,
  type IncrementalState,
} from './utils/stepIncremental';

/** A streamed reader of `blame --incremental` output (card `bl-3`). */
export interface IncrementalReader {
  /**
   * Reads the next bytes of the output.
   * @returns The groups the bytes completed, in arrival order (a group is complete when
   *   its `filename` line has arrived); `undefined` once any check failed, and for
   *   every later push.
   */
  push(chunk: Uint8Array): readonly BlameGroup[] | undefined;
  /**
   * Closes the output.
   * @param lineCount - The line count of the blamed content.
   * @returns The table in final line order, or `truncated` when the reader broke, bytes
   *   after the last LF remain, a group is open, or the groups do not cover lines 1 to
   *   `lineCount` exactly once.
   */
  end(
    lineCount: number,
  ): Result<FileBlame, { kind: typeof BLAME_ERROR.truncated }>;
}

const TRUNCATED = {
  ok: false,
  error: { kind: BLAME_ERROR.truncated },
} as const;

/** Whether groups sorted by final line cover 1 to `lineCount` once, without gap or overlap. */
const coversOnce = (groups: BlameGroup[], lineCount: number) => {
  let next = 1;
  for (const group of groups) {
    next = group.finalLine === next ? next + group.count : Number.NaN;
  }
  return next - 1 === lineCount;
};

/**
 * Creates a reader that checks `blame --incremental` output as it streams. It keeps
 * the bytes after the last LF, the per-commit details, the open group and the groups
 * read so far, never the whole output.
 * @param requested - The path bytes asked for; a group carries `origPath` only when
 *   git names another path.
 */
export function createIncrementalReader(
  requested: Uint8Array,
): IncrementalReader {
  const state: IncrementalState = {
    requested,
    commits: new Map(),
    width: undefined,
    open: undefined,
    broken: false,
  };
  const groups: BlameGroup[] = [];
  let rest: Buffer = Buffer.alloc(0);
  return {
    push(chunk) {
      if (state.broken) {
        return undefined;
      }
      const bytes = Buffer.concat([rest, chunk]);
      const completed: BlameGroup[] = [];
      let start = 0;
      for (
        let end = bytes.indexOf(0x0a);
        end !== -1 && !state.broken;
        end = bytes.indexOf(0x0a, start)
      ) {
        const group = stepIncremental(state, bytes.subarray(start, end));
        start = end + 1;
        if (group !== undefined) {
          completed.push(group);
          groups.push(group);
        }
      }
      rest = Buffer.from(bytes.subarray(start));
      return state.broken ? undefined : completed;
    },
    end(lineCount) {
      const sorted = [...groups].sort((a, b) => a.finalLine - b.finalLine);
      return state.broken ||
        rest.length > 0 ||
        state.open !== undefined ||
        !coversOnce(sorted, lineCount)
        ? TRUNCATED
        : { ok: true, value: { lineCount, groups: sorted } };
    },
  };
}
