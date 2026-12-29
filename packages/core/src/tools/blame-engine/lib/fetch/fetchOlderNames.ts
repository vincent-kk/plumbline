import {
  GIT_ERROR,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import type { BlameError } from '../../types/fileBlame';
import { listMissingObjects } from './listMissingObjects';
import { listAddingCommits } from './renames/listAddingCommits';
import { listDeletedBlobs } from './renames/listDeletedBlobs';
import { readRenameSource } from './renames/readRenameSource';

/**
 * Goes one rename back from `paths` and fetches the whole history of the older names
 * (card `bl-10`), in at most two fetches however often the file changed under them: the
 * files the renaming commits delete, when git needs their content to tell which one was
 * renamed, and then every object the older names lack.
 * @param head - The commit whose history is searched.
 * @param paths - The names to go back from.
 * @param fetchNew - Fetches the ids it has not fetched yet, in one call.
 * @returns The older names, none when no rename was found; or the failure of a fetch. A
 *   listing that fails finds no name, and the caller's next blame tells what is missing.
 */
export async function fetchOlderNames(
  runner: GitRunner,
  wt: RepoWorktree,
  head: Sha,
  paths: readonly Uint8Array[],
  fetchNew: (ids: readonly Sha[]) => Promise<Result<void, BlameError>>,
  signal?: AbortSignal,
): Promise<Result<Uint8Array[], BlameError>> {
  const added = (
    await Promise.all(
      paths.map(async (path) =>
        (await listAddingCommits(runner, wt, head, path, signal)).map(
          (commit) => ({ commit, path }),
        ),
      ),
    )
  ).flat();
  const readSources = (from: typeof added) =>
    Promise.all(
      from.map(async ({ commit, path }) => ({
        commit,
        path,
        source: await readRenameSource(runner, wt, commit, path, signal),
      })),
    );
  let sources = await readSources(added);
  const undecided = sources.filter(
    ({ source }) => source === GIT_ERROR.dataNotFetched,
  );
  if (undecided.length > 0) {
    const commits = undecided.map(({ commit }) => commit);
    const compared = await fetchNew(
      await listDeletedBlobs(runner, wt, commits, signal),
    );
    if (!compared.ok) {
      return compared;
    }
    sources = [
      ...sources.filter(({ source }) => source !== GIT_ERROR.dataNotFetched),
      ...(await readSources(undecided)),
    ];
  }
  const older = sources.flatMap(({ source }) =>
    source instanceof Uint8Array ? [source] : [],
  );
  if (older.length === 0) {
    return { ok: true, value: [] };
  }
  const missing = await listMissingObjects(runner, wt, head, older, signal);
  const fetched = await fetchNew(missing.ok ? missing.value : []);
  return fetched.ok ? { ok: true, value: older } : fetched;
}
