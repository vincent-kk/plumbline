import {
  GIT_OPTION,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLAME_ERROR } from '../../constants/errorKinds';
import type { BlameOptions } from '../../types/blameSettings';
import type { BlameError, BlameGroup, FileBlame } from '../../types/fileBlame';
import { coalesceGroups } from '../parse/coalesceGroups';
import { asBlameError } from '../errors/asBlameError';
import { readRevisionLineCount } from './utils/readRevisionLineCount';
import { refusedIgnoreFile } from './utils/refusedIgnoreFile';
import { streamIncremental } from './utils/streamIncremental';

/** Makes `blame` print each group as soon as it finds it. */
const INCREMENTAL = '--incremental';

/**
 * Blames a whole file at `revision` as a background call that streams (cards `bl-1`,
 * `bl-2`): `blame --incremental`, whose groups reach `onGroups` as they arrive. When git
 * refuses the ignore file, the blame streams again with `options.fallback`. The table
 * is coalesced as git coalesces porcelain output, so it encodes to the same bytes.
 * @returns The table and the options it was made with, `cancelled` when the signal
 *   aborted while git ran, `truncated`, or the failure.
 */
export async function runStreamedBlame(
  runner: GitRunner,
  wt: RepoWorktree,
  file: Uint8Array,
  revision: Sha,
  options: BlameOptions,
  {
    signal,
    onGroups,
  }: {
    signal?: AbortSignal;
    onGroups?: (groups: readonly BlameGroup[], lineCount: number) => void;
  } = {},
): Promise<Result<{ blame: FileBlame; options: BlameOptions }, BlameError>> {
  const name = Buffer.from(file).toString();
  const lines = await readRevisionLineCount(runner, wt, revision, name, {
    signal,
  });
  if (!lines.ok) {
    return lines;
  }
  const streamWith = (chosen: BlameOptions) =>
    streamIncremental(
      runner,
      wt,
      file,
      [INCREMENTAL, ...chosen.args, revision, GIT_OPTION.beforePaths, name],
      lines.value,
      { signal, onGroups },
    );
  let used = options;
  let streamed = await streamWith(used);
  if (
    !streamed.ok &&
    streamed.error.kind !== BLAME_ERROR.truncated &&
    used.fallback &&
    refusedIgnoreFile(streamed.error)
  ) {
    used = used.fallback;
    streamed = await streamWith(used);
  }
  if (!streamed.ok) {
    const { error } = streamed;
    return {
      ok: false,
      error:
        error.kind === BLAME_ERROR.truncated
          ? error
          : asBlameError(error, wt.partialClone),
    };
  }
  const blame = {
    lineCount: streamed.value.lineCount,
    groups: coalesceGroups(streamed.value.groups),
  };
  return { ok: true, value: { blame, options: used } };
}
