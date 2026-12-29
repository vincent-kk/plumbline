import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  GitRunError,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { PATCH_OPTIONS } from '../constants/historyOptions';
import type { CommitPatch, ReadOptions } from '../types/history';
import { assertCommitId } from './utils/assertCommitId';

/**
 * Reads one commit's header, stat and patch with the fixed options of this module's
 * `DETAIL.md`, streaming the output and stopping at `limitBytes`.
 * @param limitBytes - The most bytes of text; a cut text ends at a whole line.
 * @returns The text and whether the limit cut it, or the git failure.
 * @throws TypeError (as a rejection) when `commit` is not a full commit id.
 */
export async function readCommitPatch(
  runner: GitRunner,
  wt: RepoWorktree,
  commit: Sha,
  limitBytes: number,
  { signal, mayFetch = false }: ReadOptions = {},
): Promise<Result<CommitPatch, GitError>> {
  assertCommitId(commit);
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of runner.stream(
      wt,
      [GIT_SUBCOMMAND.log, GIT_OPTION.oneCommit, ...PATCH_OPTIONS, commit],
      { signal, background: !mayFetch },
    )) {
      chunks.push(Buffer.from(chunk));
      size += chunk.length;
      if (size > limitBytes) {
        break;
      }
    }
  } catch (error) {
    if (error instanceof GitRunError) {
      return { ok: false, error: error.error };
    }
    throw error;
  }
  const bytes = Buffer.concat(chunks);
  if (bytes.length <= limitBytes) {
    return {
      ok: true,
      value: { text: bytes.toString('utf8'), truncated: false },
    };
  }
  const cut = bytes.lastIndexOf(0x0a, limitBytes - 1) + 1 || limitBytes;
  return {
    ok: true,
    value: { text: bytes.subarray(0, cut).toString('utf8'), truncated: true },
  };
}
