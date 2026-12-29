import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '#core/tools/git';
import { GIT_BOUNDARY_FILE } from '#core/tools/repo';

/** Makes `rev-parse` print where the named file of the git folder lives. */
const GIT_PATH = '--git-path';

/** Where a worktree's shallow boundary and grafts live. */
export interface GitFilePaths {
  readonly shallow: string;
  readonly grafts: string;
}

/**
 * Finds the worktree's `shallow` and `info/grafts` files with `rev-parse --git-path`
 * (card `km-1`); the paths do not change, so callers may remember them.
 * @returns The absolute paths, or the failure of the `rev-parse` call.
 */
export async function readGitFilePaths(
  runner: GitRunner,
  wt: Worktree,
  signal?: AbortSignal,
): Promise<Result<GitFilePaths, GitError>> {
  const paths = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.revParse,
      GIT_OPTION.absolutePaths,
      GIT_PATH,
      GIT_BOUNDARY_FILE.shallow,
      GIT_PATH,
      GIT_BOUNDARY_FILE.grafts,
    ],
    { background: true, signal },
  );
  if (!paths.ok) {
    return paths;
  }
  const [shallow = '', grafts = ''] = Buffer.from(paths.value)
    .toString()
    .split('\n');
  return { ok: true, value: { shallow, grafts } };
}
