import {
  GIT_ERROR,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { BLOB_OBJECT_TYPE } from '../../constants/gitTexts';
import type { ReadOptions } from '../types/history';
import { assertCommitId } from './utils/assertCommitId';
import { readLinkedCommit } from './utils/readLinkedCommit';

/** How git says that a path holds no file: a submodule, or one that is not there. */
const MAYBE_LINKED: readonly GitError['kind'][] = [
  GIT_ERROR.fatal,
  GIT_ERROR.dataNotFetched,
];

/**
 * Reads the raw bytes of `path` at `commit`, without textconv or filters.
 * @param path - The file's path in that commit, relative to the worktree root.
 * @returns The bytes, for a submodule the line that names its commit, or the git failure, such as a path the commit does not have.
 * @throws TypeError (as a rejection) when `commit` is not a full commit id.
 */
export async function readRevisionFile(
  runner: GitRunner,
  wt: RepoWorktree,
  commit: Sha,
  path: Uint8Array,
  { signal, mayFetch = false }: ReadOptions = {},
): Promise<Result<Uint8Array, GitError>> {
  assertCommitId(commit);
  const name = Buffer.from(path).toString('utf8');
  const options = { signal, background: !mayFetch };
  const file = await runner.run(
    wt,
    [GIT_SUBCOMMAND.catFile, BLOB_OBJECT_TYPE, `${commit}:${name}`],
    options,
  );
  if (file.ok || !MAYBE_LINKED.includes(file.error.kind)) {
    return file;
  }
  const linked = await readLinkedCommit(runner, wt, commit, name, options);
  return linked === undefined
    ? file
    : { ok: true, value: Buffer.from(`Subproject commit ${linked}\n`) };
}
