import {
  GIT_ERROR,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLAME_ERROR } from '#core/tools/blame-engine/constants/errorKinds';
import type { BlameOptions } from '#core/tools/blame-engine/types/blameSettings';
import type {
  BlameError,
  FileBlame,
} from '#core/tools/blame-engine/types/fileBlame';
import { fetchObjects } from '#core/tools/blame-engine/lib/fetch/fetchObjects';
import { fetchOlderNames } from '#core/tools/blame-engine/lib/fetch/fetchOlderNames';
import { runBlame } from '../../runBlame';

/**
 * Blames in a partial clone until nothing is missing (card `bl-10`). When git names a
 * missing object, the file had another name before: the history of the next older name is
 * fetched whole, so the fetches follow the renames and not the edits. A named object that
 * this does not bring, as after a merge that renames, is fetched by itself.
 * @param runner - Starts every git call.
 * @param wt - The worktree blamed in.
 * @param path - The path's bytes.
 * @param at - The commit blamed, or `undefined` for the working tree file.
 * @param options - The blame options of every try.
 * @param fetch - The promisor `remote`, the `head` whose history holds the older names,
 *   the `signal` that aborts the git calls, and `lazyFetch`, which lets the blame fetch by
 *   itself.
 * @returns The table, or the failure of a blame or a fetch; `fetch-failed` with
 *   `data-not-fetched` when git still misses an object that was fetched already, and
 *   `deferred-partial-clone` when git cannot find the path and names no object.
 */
export async function blameFetchingMissing(
  runner: GitRunner,
  wt: RepoWorktree,
  path: Uint8Array,
  at: Sha | undefined,
  options: BlameOptions,
  {
    remote,
    head,
    signal,
    lazyFetch,
  }: {
    remote: string;
    head: Sha;
    signal: AbortSignal | undefined;
    lazyFetch: boolean;
  },
): Promise<Result<{ blame: FileBlame; options: BlameOptions }, BlameError>> {
  const asked = new Set<Sha>();
  const fetchNew = async (
    ids: readonly Sha[],
  ): Promise<Result<void, BlameError>> => {
    const wanted = [...new Set(ids)].filter((id) => !asked.has(id));
    wanted.forEach((id) => asked.add(id));
    return wanted.length === 0
      ? { ok: true, value: undefined }
      : fetchObjects(runner, wt, remote, wanted, signal);
  };
  const nameOf = (name: Uint8Array) => Buffer.from(name).toString('hex');
  const known = new Set([nameOf(path)]);
  let names: readonly Uint8Array[] = [path];
  for (;;) {
    const run = await runBlame(runner, wt, path, at, options, {
      signal,
      lazyFetch,
    });
    if (run.ok || run.error.kind !== BLAME_ERROR.deferredPartialClone) {
      return run;
    }
    const { missing } = run.error;
    if (missing === undefined) {
      return run;
    }
    if (asked.has(missing)) {
      return {
        ok: false,
        error: {
          kind: BLAME_ERROR.fetchFailed,
          reason: GIT_ERROR.dataNotFetched,
        },
      };
    }
    const older = await fetchOlderNames(
      runner,
      wt,
      head,
      names,
      fetchNew,
      signal,
    );
    if (!older.ok) {
      return older;
    }
    names = older.value.filter((name) => !known.has(nameOf(name)));
    names.forEach((name) => known.add(nameOf(name)));
    const named = await fetchNew([missing]);
    if (!named.ok) {
      return named;
    }
  }
}
