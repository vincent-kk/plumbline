import {
  GIT_SUBCOMMAND,
  GitRunError,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
  type Worktree,
} from '#core/tools/git';
import { IGNORE_BROKEN_REFERENCES } from '../../constants/references';

/**
 * Finds the commits that references contain by walking all they contain, in one background
 * call. It leaves nothing out of the walk, so no commit time can end it early; it ends once
 * every commit was met.
 * @param references - The option of `rev-list` that names the references.
 * @returns Those of `commits` that were met.
 */
export async function findReached(
  runner: GitRunner,
  wt: Worktree,
  commits: readonly Sha[],
  references: string,
  signal?: AbortSignal,
): Promise<Result<ReadonlySet<Sha>, GitError>> {
  const wanted = new Set(commits);
  const met = new Set<Sha>();
  const args = [GIT_SUBCOMMAND.revList, IGNORE_BROKEN_REFERENCES, references];
  let line = '';
  try {
    for await (const chunk of runner.stream(wt, args, {
      background: true,
      signal,
    })) {
      const lines = (line + Buffer.from(chunk).toString()).split('\n');
      line = lines.pop() ?? '';
      lines.filter((id) => wanted.has(id)).forEach((id) => met.add(id));
      if (met.size === wanted.size) {
        break;
      }
    }
  } catch (error) {
    if (error instanceof GitRunError) {
      return { ok: false, error: error.error };
    }
    throw error;
  }
  return { ok: true, value: met };
}
