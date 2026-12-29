import {
  createSharedRead,
  type GitError,
  type GitRunner,
  type Result,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import type { WorktreeMemory } from '../../types/worktreeMemory';
import { readGitFilePaths, type GitFilePaths } from '../key/readGitFilePaths';

/**
 * Gives the paths of the boundary files, read once per worktree for all who ask. A read
 * that failed, or that nobody waits for any more, is made again by the next request.
 * @param signal - Ends this wait alone; the read ends with the last one.
 */
export async function pathsOf(
  runner: GitRunner,
  wt: RepoWorktree,
  memory: WorktreeMemory,
  signal?: AbortSignal,
): Promise<Result<GitFilePaths, GitError>> {
  memory.paths ??= createSharedRead(
    (ended) => readGitFilePaths(runner, wt, ended),
    () => (memory.paths = undefined),
  );
  const reading = memory.paths;
  const paths = await reading.wait(signal);
  if (!paths.ok && memory.paths === reading) {
    memory.paths = undefined;
  }
  return paths;
}
