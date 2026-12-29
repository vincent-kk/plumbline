import {
  GIT_ERROR,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLAME_ERROR } from '../../constants/errorKinds';
import { TREE_FILTER_PREFIX } from '../../constants/gitTexts';
import type { BlameError } from '../../types/fileBlame';
import { fetchObjects } from './fetchObjects';
import { listMissingObjects } from './listMissingObjects';
import { readPromisorRemote } from './readPromisorRemote';

/**
 * Fetches, in one call, the objects of `path`'s history at `head` that a partial clone
 * lacks (card `bl-10`). Without the trees on the way git cannot list them: a `tree:0` clone
 * fetches nothing here, nor does another clone that lacks one.
 * @returns The promisor remote for the fetches that follow, and `lazyFetch`, which tells
 *   that git has to fetch by itself while it blames; or `fetch-failed` when there is no
 *   usable remote or the fetch failed.
 */
export async function prefetchBlameObjects(
  runner: GitRunner,
  wt: RepoWorktree,
  head: Sha,
  path: Uint8Array,
  signal?: AbortSignal,
): Promise<Result<{ remote: string; lazyFetch: boolean }, BlameError>> {
  const promisor = await readPromisorRemote(runner, wt, signal);
  if (!promisor.ok || promisor.value === undefined) {
    return {
      ok: false,
      error: {
        kind: BLAME_ERROR.fetchFailed,
        reason: promisor.ok ? GIT_ERROR.fatal : promisor.error.kind,
      },
    };
  }
  const { remote, filter } = promisor.value;
  if (filter?.startsWith(TREE_FILTER_PREFIX)) {
    return { ok: true, value: { remote, lazyFetch: true } };
  }
  const missing = await listMissingObjects(runner, wt, head, [path], signal);
  if (missing.ok && missing.value.length > 0) {
    const fetched = await fetchObjects(
      runner,
      wt,
      remote,
      missing.value,
      signal,
    );
    if (!fetched.ok) {
      return fetched;
    }
  }
  const lacksTree =
    !missing.ok && missing.error.kind === GIT_ERROR.dataNotFetched;
  return { ok: true, value: { remote, lazyFetch: lacksTree } };
}
