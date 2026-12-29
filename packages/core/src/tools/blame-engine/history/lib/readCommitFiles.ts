import {
  GIT_DIFF_FORM,
  GIT_ERROR,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
} from '#core/tools/git';
import { readCutCommits, type RepoWorktree } from '#core/tools/repo';
import { FULL_OBJECT_IDS, RAW_CHANGES } from '../../constants/gitTexts';
import {
  FIRST_PARENT_DIFF,
  SAME_CONTENT_MOVES,
} from '../constants/historyOptions';
import type { CommitFiles, CommitFilesOptions } from '../types/history';
import { assertCommitId } from './utils/assertCommitId';
import { parseChanges } from './utils/parseChanges';

/** Prints the parents before the changes. */
const PARENTS = '--format=%P';
/** Prints the lines of each change after them. git reads the contents for it. */
const LINES = '--numstat';

/**
 * Lists the files a commit changed against its first parent, or against the empty tree when
 * the repository has none.
 * @param limit - The most files to return.
 * @returns The files and the number of all, or the git failure. When a partial clone lacks a content that `mayFetch`
 *   would have brought, the files come without their lines, and one that was renamed and changed as two; when it lacks
 *   the folders, it fails with `data-not-fetched`.
 * @throws TypeError (as a rejection) when `commit` is not a full commit id.
 */
export async function readCommitFiles(
  runner: Pick<GitRunner, 'run'>,
  wt: RepoWorktree,
  commit: Sha,
  limit: number,
  { countsLines = true, mayFetch = false, signal }: CommitFilesOptions = {},
): Promise<Result<CommitFiles, GitError>> {
  assertCommitId(commit);
  const list = (...form: string[]) =>
    runner.run(
      wt,
      [
        GIT_SUBCOMMAND.log,
        GIT_OPTION.oneCommit,
        GIT_OPTION.nulTerminated,
        PARENTS,
        RAW_CHANGES,
        FULL_OBJECT_IDS,
        ...GIT_DIFF_FORM,
        FIRST_PARENT_DIFF,
        ...form,
        commit,
      ],
      { signal, background: !mayFetch },
    );
  // Counting brings all contents of a partial clone at once, where the search for renames would bring some.
  const isCounted = countsLines || wt.partialClone;
  const first = await list(...(isCounted ? [LINES] : []));
  const isLacking = !first.ok && first.error.kind === GIT_ERROR.dataNotFetched;
  const output = isLacking ? await list(SAME_CONTENT_MOVES) : first;
  const isUncounted = isLacking || !isCounted;
  if (!output.ok) {
    return output;
  }
  const bytes = Buffer.from(output.value);
  const end = bytes.indexOf(0);
  const [parent = ''] = bytes
    .subarray(0, end === -1 ? undefined : end)
    .toString('latin1')
    .trim()
    .split(' ');
  const isCut = parent === '' && (await readCutCommits(wt)).has(commit);
  const files = end === -1 ? [] : parseChanges(bytes.subarray(end + 1));
  return {
    ok: true,
    value: {
      ...(parent !== '' && { parent }),
      ...(isCut && { parentIsMissing: true }),
      files: files
        .slice(0, limit)
        .map((file) => (isUncounted ? { ...file, isUncounted } : file)),
      total: files.length,
    },
  };
}
