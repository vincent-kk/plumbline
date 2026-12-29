import { asBlameError } from '#core/tools/blame-engine/lib/errors/asBlameError';
import { createIncrementalReader } from '#core/tools/blame-engine/lib/parse/createIncrementalReader';
import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLAME_ERROR } from '../../constants/errorKinds';
import type { BlameError } from '../../types/fileBlame';
import { AS_COMMITTED } from '../constants/committedLines';
import type { LineRange } from '../types/history';
import { assertCommitId } from './utils/assertCommitId';
import { assertLineNumber } from './utils/assertLineNumber';

/** Lines of a text that may not be committed. */
export interface PresentLines extends Required<LineRange> {
  readonly head: Sha;
  /** The path of the file now; `head` may have it under another one, as before `git mv`. */
  readonly path: Uint8Array;
  /** The whole text as it is now, saved or not. */
  readonly contents: Uint8Array;
}

/** Lines of a file as `head` has it. */
export type CommittedLines = Required<LineRange> & Pick<PresentLines, 'path'>;

/**
 * Finds which lines of `HEAD` some lines of a text are, in one background call: a blame that ends at `HEAD`
 * gives every line that is there to it, by its number there.
 * @param detectMovedLines - Whether lines that stand elsewhere in `HEAD` count too, as they do for blame
 *   by a setting of the user. They are asked for only when no line is where it was.
 * @returns From the first of them to the last, with what was deleted between, and the path there; of moved
 *   ones the longest part that stayed together. `undefined` when none is committed. Or why it cannot be
 *   told, as for a blame of the file, and `truncated` when `HEAD` is on another history than `head` by now.
 * @throws TypeError (as a rejection) when `head` is no full commit id or a line is no line number.
 */
export async function readCommittedLines(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  { head, path, line, lastLine, contents }: PresentLines,
  detectMovedLines: boolean,
  signal?: AbortSignal,
): Promise<Result<CommittedLines | undefined, BlameError>> {
  assertCommitId(head);
  assertLineNumber(line);
  assertLineNumber(lastLine);
  const find = async (options: readonly string[]) => {
    const output = await runner.run(
      wt,
      [
        ...[GIT_SUBCOMMAND.blame, ...AS_COMMITTED, ...options],
        ...[`-L${line},${lastLine}`, `^${head}`, GIT_OPTION.beforePaths],
        Buffer.from(path).toString('utf8'),
      ],
      { signal, background: true, stdin: contents },
    );
    if (!output.ok) {
      const error = asBlameError(output.error, wt.partialClone);
      return { ok: false as const, error };
    }
    const groups = createIncrementalReader(path).push(output.value);
    // The blame ends where the history of `head` begins; elsewhere only when `HEAD` does not lead to it.
    if (
      groups === undefined ||
      groups.some(({ boundary, commit }) => boundary && commit !== head)
    ) {
      const error = { kind: BLAME_ERROR.truncated };
      return { ok: false as const, error };
    }
    const value = groups
      .filter(({ commit }) => commit === head)
      .map(({ count, origLine, origPath = path }) => ({
        ...{ path: origPath, line: origLine },
        lastLine: origLine + count - 1,
      }));
    return { ok: true as const, value };
  };
  const present = await find([]);
  if (!present.ok) {
    return present;
  }
  const [first] = present.value;
  if (first !== undefined) {
    return {
      ok: true,
      value: {
        path: first.path,
        line: Math.min(...present.value.map((part) => part.line)),
        lastLine: Math.max(...present.value.map((part) => part.lastLine)),
      },
    };
  }
  const moved = detectMovedLines
    ? await find([GIT_OPTION.detectMoves])
    : present;
  if (!moved.ok) {
    return moved;
  }
  const lengthOf = (part: Required<LineRange>) => part.lastLine - part.line;
  const [longest] = moved.value.toSorted((a, b) => lengthOf(b) - lengthOf(a));
  return { ok: true, value: longest };
}
