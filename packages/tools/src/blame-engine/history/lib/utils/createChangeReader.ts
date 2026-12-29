import { ENTRY_MARK } from '../../constants/lineHistory';
import type { LineChange } from '../../types/history';
import { parseLineChange } from './parseLineChange';

/** A mark counts at the start of a line only, where a patch has one of its own signs. */
const START = `\n${ENTRY_MARK}`;

/** Reads the output of `log -L` in `LINE_FORMAT` as it comes. */
export interface ChangeReader {
  /** @returns The commits that ended with this part. */
  push(chunk: Uint8Array): readonly LineChange[];
  /**
   * @param isCut - Whether the output ends anywhere. The last commit then counts only when the place of
   *   the line was still read.
   * @returns The last commit, if there is one.
   */
  end(isCut: boolean): readonly LineChange[];
}

/** Creates it. It keeps only the text of the commit that has not ended. */
export function createChangeReader(): ChangeReader {
  let rest = '\n';
  /** What stands before the first mark is no commit, and is left out like every other text that is none. */
  const read = (texts: readonly string[]) =>
    texts.map(parseLineChange).filter((change) => change !== undefined);
  return {
    push: (chunk) => {
      const parts = (rest + Buffer.from(chunk).toString('latin1')).split(START);
      rest = parts.pop() ?? '';
      return read(parts);
    },
    end: (isCut) =>
      read([rest]).filter(({ line }) => !isCut || line !== undefined),
  };
}
