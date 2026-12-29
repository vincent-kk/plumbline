import {
  GIT_FETCH,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLAME_ERROR } from '../../constants/errorKinds';
import type { BlameError } from '../../types/fileBlame';

/**
 * Fetches the objects `ids` from the promisor remote in one call, as the user asked
 * (card `bl-10`), in the form `GIT_FETCH.objects`, with the ids on standard input.
 * @returns Nothing, or `fetch-failed` with the git failure's kind.
 */
export async function fetchObjects(
  runner: GitRunner,
  wt: RepoWorktree,
  remote: string,
  ids: readonly Sha[],
  signal?: AbortSignal,
): Promise<Result<void, BlameError>> {
  const fetched = await runner.run(
    wt,
    [GIT_SUBCOMMAND.fetch, remote, ...GIT_FETCH.objects],
    { stdin: Buffer.from(`${ids.join('\n')}\n`), userAction: true, signal },
  );
  return fetched.ok
    ? { ok: true, value: undefined }
    : {
        ok: false,
        error: { kind: BLAME_ERROR.fetchFailed, reason: fetched.error.kind },
      };
}
