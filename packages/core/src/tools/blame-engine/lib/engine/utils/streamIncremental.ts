import {
  GIT_SUBCOMMAND,
  GitRunError,
  type GitError,
  type GitRunner,
  type Result,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLAME_ERROR } from '#core/tools/blame-engine/constants/errorKinds';
import type {
  BlameGroup,
  FileBlame,
} from '#core/tools/blame-engine/types/fileBlame';
import { createIncrementalReader } from '../../parse/createIncrementalReader';

/**
 * Runs one `blame --incremental` call as a background call and reads its output as
 * it streams, passing the groups each chunk completes to `onGroups`. A broken line
 * stops the call at once.
 * @param args - The blame arguments after the subcommand.
 * @returns The table, `truncated`, or the git failure.
 */
export async function streamIncremental(
  runner: GitRunner,
  wt: RepoWorktree,
  file: Uint8Array,
  args: readonly string[],
  lineCount: number,
  {
    signal,
    onGroups,
  }: {
    signal?: AbortSignal;
    onGroups?: (groups: readonly BlameGroup[], lineCount: number) => void;
  },
): Promise<
  Result<FileBlame, GitError | { kind: typeof BLAME_ERROR.truncated }>
> {
  const reader = createIncrementalReader(file);
  try {
    for await (const chunk of runner.stream(
      wt,
      [GIT_SUBCOMMAND.blame, ...args],
      {
        background: true,
        signal,
      },
    )) {
      const groups = reader.push(chunk);
      if (groups === undefined) {
        return { ok: false, error: { kind: BLAME_ERROR.truncated } };
      }
      if (groups.length > 0) {
        onGroups?.(groups, lineCount);
      }
    }
  } catch (error) {
    if (error instanceof GitRunError) {
      return { ok: false, error: error.error };
    }
    throw error;
  }
  return reader.end(lineCount);
}
